using System.Collections.Generic;
using System.IO;
using System.Linq;

namespace ShapeEditor.Config;

public static class DirectoryFinder
{
    /// 按顺序返回第一个存在的目录；全部不存在时返回 null。
    public static string FindFirstExisting(IEnumerable<string> candidates)
    {
        return candidates.FirstOrDefault(dir => Directory.Exists(dir));
    }
}
