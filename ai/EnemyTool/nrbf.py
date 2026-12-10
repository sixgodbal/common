import gzip
import struct

PRIMITIVE_FORMATS = {
    1: ("?", 1),
    2: ("B", 1),
    6: ("d", 8),
    7: ("h", 2),
    8: ("i", 4),
    9: ("q", 8),
    10: ("b", 1),
    11: ("f", 4),
    14: ("H", 2),
    15: ("I", 4),
    16: ("Q", 8),
}


class Ref:
    def __init__(self, object_id):
        self.object_id = object_id


class NullRun:
    def __init__(self, count):
        self.count = count


class NrbfReader:
    def __init__(self, data):
        self.data = data
        self.pos = 0
        self.root_id = None
        self.objects = {}
        self.class_infos = {}

    def u8(self):
        value = self.data[self.pos]
        self.pos += 1
        return value

    def i32(self):
        value = struct.unpack_from("<i", self.data, self.pos)[0]
        self.pos += 4
        return value

    def string(self):
        length = 0
        shift = 0
        while True:
            byte = self.u8()
            length |= (byte & 0x7F) << shift
            if not byte & 0x80:
                break
            shift += 7
        text = self.data[self.pos:self.pos + length].decode("utf-8")
        self.pos += length
        return text

    def primitive(self, code):
        if code not in PRIMITIVE_FORMATS:
            raise ValueError("unsupported primitive type %d" % code)
        fmt, size = PRIMITIVE_FORMATS[code]
        value = struct.unpack_from("<" + fmt, self.data, self.pos)[0]
        self.pos += size
        return value

    def read_class_info(self):
        object_id = self.i32()
        name = self.string()
        count = self.i32()
        names = [self.string() for _ in range(count)]
        return object_id, name, names

    def read_type_extra(self, kind):
        if kind == 0 or kind == 7:
            return self.u8()
        if kind == 3:
            return self.string()
        if kind == 4:
            return (self.string(), self.i32())
        return None

    def read_member_types(self, count):
        kinds = [self.u8() for _ in range(count)]
        extras = [self.read_type_extra(kind) for kind in kinds]
        return kinds, extras

    def read_member_values(self, kinds, extras):
        values = []
        for kind, extra in zip(kinds, extras):
            if kind == 0:
                values.append(self.primitive(extra))
            else:
                values.append(self.resolve_null(self.read_record()))
        return values

    def resolve_null(self, value):
        return None if isinstance(value, NullRun) else value

    def read_array_items(self, length):
        items = []
        while len(items) < length:
            value = self.read_record()
            if isinstance(value, NullRun):
                items.extend([None] * value.count)
            else:
                items.append(value)
        return items

    def register_class(self, object_id, name, names, values):
        obj = {"_class": name}
        obj.update(zip(names, values))
        self.objects[object_id] = obj
        return obj

    def read_record(self):
        kind = self.u8()

        if kind == 0:
            self.root_id = self.i32()
            self.i32()
            self.i32()
            self.i32()
            return None

        if kind == 1:
            object_id = self.i32()
            metadata_id = self.i32()
            name, names, kinds, extras = self.class_infos[metadata_id]
            return self.register_class(object_id, name, names, self.read_member_values(kinds, extras))

        if kind == 4:
            object_id, name, names = self.read_class_info()
            kinds, extras = self.read_member_types(len(names))
            self.class_infos[object_id] = (name, names, kinds, extras)
            return self.register_class(object_id, name, names, self.read_member_values(kinds, extras))

        if kind == 5:
            object_id, name, names = self.read_class_info()
            kinds, extras = self.read_member_types(len(names))
            self.i32()
            self.class_infos[object_id] = (name, names, kinds, extras)
            return self.register_class(object_id, name, names, self.read_member_values(kinds, extras))

        if kind == 6:
            object_id = self.i32()
            value = self.string()
            self.objects[object_id] = value
            return value

        if kind == 7:
            object_id = self.i32()
            array_type = self.u8()
            rank = self.i32()
            lengths = [self.i32() for _ in range(rank)]
            if array_type in (3, 4, 5):
                for _ in range(rank):
                    self.i32()
            item_kind = self.u8()
            item_extra = self.read_type_extra(item_kind)
            total = 1
            for length in lengths:
                total *= length
            if item_kind == 0:
                values = [self.primitive(item_extra) for _ in range(total)]
            else:
                values = self.read_array_items(total)
            self.objects[object_id] = values
            return values

        if kind == 8:
            return self.primitive(self.u8())

        if kind == 9:
            return Ref(self.i32())

        if kind == 10:
            return NullRun(1)

        if kind == 11:
            return None

        if kind == 12:
            self.i32()
            self.string()
            return None

        if kind == 13:
            return NullRun(self.u8())

        if kind == 14:
            return NullRun(self.i32())

        if kind == 15:
            object_id = self.i32()
            length = self.i32()
            code = self.u8()
            fmt, size = PRIMITIVE_FORMATS[code]
            values = list(struct.unpack_from("<%d%s" % (length, fmt), self.data, self.pos))
            self.pos += length * size
            self.objects[object_id] = values
            return values

        if kind == 16 or kind == 17:
            object_id = self.i32()
            length = self.i32()
            items = self.read_array_items(length)
            self.objects[object_id] = items
            return items

        raise ValueError("unsupported NRBF record type %d" % kind)

    def parse(self):
        while self.data[self.pos] != 11:
            self.read_record()
        return self.resolve(self.objects[self.root_id])

    def resolve(self, value):
        if isinstance(value, Ref):
            return self.resolve(self.objects[value.object_id])
        if isinstance(value, dict):
            for key in value:
                value[key] = self.resolve(value[key])
            return value
        if isinstance(value, list):
            return [self.resolve(item) for item in value]
        return value


def load_shape_bytes(path):
    with gzip.open(path, "rb") as file:
        data = file.read()
    return NrbfReader(data).parse()
