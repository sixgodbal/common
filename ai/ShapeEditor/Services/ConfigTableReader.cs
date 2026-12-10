using System;
using System.Collections.Generic;

namespace ShapeEditor.Services;

/// 读取配置表 xlsx。第二个工作表的第 2 行为字段名，第 3 行起为数据，首列为空的行跳过。
public static class ConfigTableReader
{
    public static List<Dictionary<string, string>> Read(string xlsxPath)
    {
        List<Dictionary<string, string>> records = new List<Dictionary<string, string>>();
        List<List<Dictionary<int, string>>> sheets = XlsxReader.ReadSheets(xlsxPath);
        if (sheets.Count < 2 || sheets[1].Count < 2)
        {
            return records;
        }

        List<Dictionary<int, string>> rows = sheets[1];
        Dictionary<int, string> names = new Dictionary<int, string>();
        foreach (KeyValuePair<int, string> cell in rows[1])
        {
            if (!string.IsNullOrWhiteSpace(cell.Value))
            {
                names[cell.Key] = cell.Value.Trim();
            }
        }

        for (int i = 2; i < rows.Count; i++)
        {
            Dictionary<int, string> cells = rows[i];
            if (!cells.TryGetValue(0, out string first) || string.IsNullOrWhiteSpace(first))
            {
                continue;
            }

            Dictionary<string, string> record = new Dictionary<string, string>(StringComparer.Ordinal);
            foreach (KeyValuePair<int, string> cell in cells)
            {
                string name = names.TryGetValue(cell.Key, out string headerName) ? headerName : "col" + cell.Key;
                record[name] = cell.Value;
            }

            records.Add(record);
        }

        return records;
    }
}
