using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using ShapeEditor.Models;

namespace ShapeEditor.Services;

/// 从 FlyItem.xlsx 读取飞行物列表（ID、des、res 列）。文件不存在或读取失败时使用内置默认值。
public static class FlyOptionLoader
{
    private static readonly int[] FallbackIds = { 1001, 2001, 100001 };

    public static List<FlyOption> Load(string xlsxPath, out string warning)
    {
        warning = null;
        List<FlyOption> options = new List<FlyOption>();
        if (File.Exists(xlsxPath))
        {
            try
            {
                foreach (List<Dictionary<int, string>> rows in XlsxReader.ReadSheets(xlsxPath))
                {
                    options = ReadOptions(rows);
                    if (options.Count > 0)
                    {
                        break;
                    }
                }
            }
            catch (Exception e)
            {
                warning = "读取 FlyItem.xlsx 失败，使用默认飞行物: " + e.Message;
            }
        }

        if (options.Count == 0)
        {
            options = FallbackIds.Select(id => new FlyOption { Id = id, Des = id.ToString() }).ToList();
        }

        return options;
    }

    private static List<FlyOption> ReadOptions(List<Dictionary<int, string>> rows)
    {
        List<FlyOption> result = new List<FlyOption>();
        bool headerFound = false;
        int idColumn = -1;
        int desColumn = -1;
        int resColumn = -1;

        foreach (Dictionary<int, string> cells in rows)
        {
            if (!headerFound)
            {
                foreach (KeyValuePair<int, string> cell in cells)
                {
                    switch (cell.Value.Trim().ToLowerInvariant())
                    {
                        case "id":
                            idColumn = cell.Key;
                            break;
                        case "des":
                            desColumn = cell.Key;
                            break;
                        case "res":
                            resColumn = cell.Key;
                            break;
                    }
                }

                headerFound = idColumn >= 0 && (desColumn >= 0 || resColumn >= 0);
                continue;
            }

            if (!cells.TryGetValue(idColumn, out string idText) || !int.TryParse(idText, out int id))
            {
                continue;
            }

            string des = ReadText(cells, desColumn);
            if (string.IsNullOrWhiteSpace(des))
            {
                des = ReadText(cells, resColumn);
            }

            result.Add(new FlyOption { Id = id, Des = des });
        }

        return result;
    }

    private static string ReadText(Dictionary<int, string> cells, int column)
    {
        return column >= 0 && cells.TryGetValue(column, out string text) ? text : string.Empty;
    }
}
