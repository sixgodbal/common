using System;
using System.Collections.Generic;
using System.IO;

namespace ShapeEditor.Services;

/// 从 Shape.xlsx 读取阵型描述：res 列为文件名，des 列为描述。
public static class ShapeDescriptionLoader
{
    public static Dictionary<string, string> Load(string xlsxPath, out string warning)
    {
        warning = null;
        Dictionary<string, string> descriptions = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        if (!File.Exists(xlsxPath))
        {
            warning = "未找到 Shape.xlsx，文件列表不显示描述";
            return descriptions;
        }

        try
        {
            foreach (List<Dictionary<int, string>> rows in XlsxReader.ReadSheets(xlsxPath))
            {
                descriptions = ReadDescriptions(rows);
                if (descriptions.Count > 0)
                {
                    break;
                }
            }
        }
        catch (Exception e)
        {
            warning = "读取 Shape.xlsx 失败，文件列表不显示描述: " + e.Message;
        }

        return descriptions;
    }

    private static Dictionary<string, string> ReadDescriptions(List<Dictionary<int, string>> rows)
    {
        Dictionary<string, string> result = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        bool headerFound = false;
        int resColumn = -1;
        int desColumn = -1;

        foreach (Dictionary<int, string> cells in rows)
        {
            if (!headerFound)
            {
                foreach (KeyValuePair<int, string> cell in cells)
                {
                    switch (cell.Value.Trim().ToLowerInvariant())
                    {
                        case "res":
                            resColumn = cell.Key;
                            break;
                        case "des":
                            desColumn = cell.Key;
                            break;
                    }
                }

                headerFound = resColumn >= 0 && desColumn >= 0;
                continue;
            }

            if (!cells.TryGetValue(resColumn, out string name) || string.IsNullOrWhiteSpace(name))
            {
                continue;
            }

            if (cells.TryGetValue(desColumn, out string des) && !string.IsNullOrWhiteSpace(des))
            {
                result[name.Trim()] = des.Trim();
            }
        }

        return result;
    }
}
