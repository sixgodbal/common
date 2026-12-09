using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Xml.Linq;

namespace ShapeEditor.Services;

/// 读取 xlsx 的所有工作表。使用共享读取打开文件，表格被 Excel 打开时也能读取。
public static class XlsxReader
{
    /// 返回每个工作表的行，每行为 列索引 -> 单元格文本。
    public static List<List<Dictionary<int, string>>> ReadSheets(string path)
    {
        using FileStream stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite);
        using ZipArchive archive = new ZipArchive(stream, ZipArchiveMode.Read);
        List<string> sharedStrings = ReadSharedStrings(archive);
        IEnumerable<ZipArchiveEntry> sheets = archive.Entries
            .Where(e => e.FullName.StartsWith("xl/worksheets/sheet", StringComparison.OrdinalIgnoreCase) &&
                        e.FullName.EndsWith(".xml", StringComparison.OrdinalIgnoreCase))
            .OrderBy(e => e.FullName, StringComparer.OrdinalIgnoreCase);

        List<List<Dictionary<int, string>>> result = new List<List<Dictionary<int, string>>>();
        foreach (ZipArchiveEntry sheet in sheets)
        {
            result.Add(ReadRows(sheet, sharedStrings));
        }

        return result;
    }

    private static List<Dictionary<int, string>> ReadRows(ZipArchiveEntry entry, List<string> sharedStrings)
    {
        List<Dictionary<int, string>> rows = new List<Dictionary<int, string>>();
        XDocument document = LoadXml(entry);
        XNamespace ns = document.Root.Name.Namespace;
        foreach (XElement row in document.Root.Descendants(ns + "row"))
        {
            Dictionary<int, string> cells = new Dictionary<int, string>();
            foreach (XElement cell in row.Elements(ns + "c"))
            {
                cells[ColumnIndex((string)cell.Attribute("r"))] = ReadCellValue(cell, sharedStrings);
            }

            rows.Add(cells);
        }

        return rows;
    }

    private static List<string> ReadSharedStrings(ZipArchive archive)
    {
        List<string> result = new List<string>();
        ZipArchiveEntry entry = archive.GetEntry("xl/sharedStrings.xml");
        if (entry == null)
        {
            return result;
        }

        XDocument document = LoadXml(entry);
        XNamespace ns = document.Root.Name.Namespace;
        foreach (XElement item in document.Root.Elements(ns + "si"))
        {
            result.Add(string.Concat(item.Descendants(ns + "t").Select(t => t.Value)));
        }

        return result;
    }

    private static string ReadCellValue(XElement cell, List<string> sharedStrings)
    {
        XNamespace ns = cell.Name.Namespace;
        string type = (string)cell.Attribute("t");

        if (string.Equals(type, "inlineStr", StringComparison.OrdinalIgnoreCase))
        {
            XElement inline = cell.Element(ns + "is");
            return inline == null ? string.Empty : string.Concat(inline.Descendants(ns + "t").Select(t => t.Value));
        }

        XElement value = cell.Element(ns + "v");
        string raw = value == null ? string.Empty : value.Value;
        if (string.Equals(type, "s", StringComparison.OrdinalIgnoreCase) &&
            int.TryParse(raw, out int sharedIndex) &&
            sharedIndex >= 0 &&
            sharedIndex < sharedStrings.Count)
        {
            return sharedStrings[sharedIndex];
        }

        return raw;
    }

    private static int ColumnIndex(string reference)
    {
        if (string.IsNullOrEmpty(reference))
        {
            return 0;
        }

        int value = 0;
        foreach (char c in reference)
        {
            if (c < 'A' || c > 'Z')
            {
                break;
            }

            value = value * 26 + (c - 'A' + 1);
        }

        return Math.Max(0, value - 1);
    }

    private static XDocument LoadXml(ZipArchiveEntry entry)
    {
        using Stream stream = entry.Open();
        return XDocument.Load(stream);
    }
}
