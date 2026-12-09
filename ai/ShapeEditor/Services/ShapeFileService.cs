using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Runtime.Serialization.Formatters.Binary;
using ShapeEditor.Models;

namespace ShapeEditor.Services;

/// 阵型 .bytes 文件读写：BinaryFormatter + GZip，与 Unity 端 FileHelper 的格式一致。
public static class ShapeFileService
{
    private const string Extension = ".bytes";

    public static List<string> ListNames(string shapeDir)
    {
        if (!Directory.Exists(shapeDir))
        {
            return new List<string>();
        }

        return Directory.EnumerateFiles(shapeDir, "*" + Extension)
            .Select(path => Path.GetFileNameWithoutExtension(path))
            .OrderBy(name => name, StringComparer.OrdinalIgnoreCase)
            .ToList();
    }

    public static string GetFilePath(string shapeDir, string name)
    {
        return Path.Combine(shapeDir, name + Extension);
    }

    public static ShapeInfo Load(string shapeDir, string name)
    {
        byte[] compressed = File.ReadAllBytes(GetFilePath(shapeDir, name));
        return Deserialize(Decompress(compressed));
    }

    public static void Save(string shapeDir, string name, ShapeInfo info)
    {
        Directory.CreateDirectory(shapeDir);
        File.WriteAllBytes(GetFilePath(shapeDir, name), Compress(Serialize(info)));
    }

    private static byte[] Serialize(ShapeInfo info)
    {
        using MemoryStream stream = new MemoryStream();
        new BinaryFormatter().Serialize(stream, info);
        return stream.ToArray();
    }

    private static ShapeInfo Deserialize(byte[] data)
    {
        using MemoryStream stream = new MemoryStream(data);
        return (ShapeInfo)new BinaryFormatter().Deserialize(stream);
    }

    private static byte[] Compress(byte[] data)
    {
        using MemoryStream output = new MemoryStream();
        using (GZipStream gzip = new GZipStream(output, CompressionMode.Compress, true))
        {
            gzip.Write(data, 0, data.Length);
        }

        return output.ToArray();
    }

    private static byte[] Decompress(byte[] data)
    {
        using MemoryStream input = new MemoryStream(data);
        using GZipStream gzip = new GZipStream(input, CompressionMode.Decompress);
        using MemoryStream output = new MemoryStream();
        gzip.CopyTo(output);
        return output.ToArray();
    }
}
