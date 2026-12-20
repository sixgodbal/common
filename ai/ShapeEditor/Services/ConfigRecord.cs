using System.Collections.Generic;
using System.Globalization;
using System.Linq;

namespace ShapeEditor.Services;

/// 配置表的一行：字段名 -> 单元格文本。
public static class ConfigRecord
{
    public static string Text(this Dictionary<string, string> record, string key)
    {
        return record.TryGetValue(key, out string value) ? value : string.Empty;
    }

    public static int Int(this Dictionary<string, string> record, string key)
    {
        return ParseInt(record.Text(key));
    }

    public static string Show(string value)
    {
        return string.IsNullOrWhiteSpace(value) ? "无" : value.Trim();
    }

    public static int ParseInt(string text)
    {
        return double.TryParse(text, NumberStyles.Float, CultureInfo.InvariantCulture, out double value) ? (int)value : 0;
    }

    /// 解析 "1|2|3" 形式的 ID 列表。
    public static List<int> Ids(string text)
    {
        return Ids(text, '|');
    }

    public static List<int> Ids(string text, char separator)
    {
        return (text ?? string.Empty)
            .Split(separator)
            .Where(part => !string.IsNullOrWhiteSpace(part))
            .Select(ParseInt)
            .Where(id => id != 0)
            .ToList();
    }

    /// 解析 "a=1;b=2" 形式的参数。
    public static Dictionary<string, string> Params(string text)
    {
        Dictionary<string, string> result = new Dictionary<string, string>();
        foreach (string item in (text ?? string.Empty).Split(';'))
        {
            int index = item.IndexOf('=');
            if (index > 0)
            {
                result[item.Substring(0, index)] = item.Substring(index + 1);
            }
        }

        return result;
    }
}
