using System;
using System.Collections.Generic;
using ShapeEditor.Models;

namespace ShapeEditor.Services;

/// 蛇身详情文本。技能部分与怪物详情一致。
public static class SnakeBodyDescriber
{
    public static string Describe(Dictionary<string, string> snake, MonsterData data)
    {
        List<string> lines = new List<string>
        {
            $"蛇身 {snake.Int("ID")}",
            string.Empty,
            $"是否障碍：{(snake.Int("isObstacle") != 0 ? "是" : "否")}    受击次数：{ConfigRecord.Show(snake.Text("hitCount"))}",
            $"图片：{ConfigRecord.Show(snake.Text("icon"))}",
            $"备注：{ConfigRecord.Show(snake.Text("col4"))}",
            string.Empty,
        };

        List<int> skillIds = ConfigRecord.Ids(snake.Text("skills"));
        lines.Add($"技能（{skillIds.Count}）");
        if (skillIds.Count == 0)
        {
            lines.Add("  无");
        }

        foreach (int skillId in skillIds)
        {
            lines.AddRange(MonsterDescriber.DescribeSkill(skillId, data));
            lines.Add(string.Empty);
        }

        return string.Join(Environment.NewLine, lines);
    }
}
