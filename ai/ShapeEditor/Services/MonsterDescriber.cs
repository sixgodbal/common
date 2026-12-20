using System;
using System.Collections.Generic;
using ShapeEditor.Models;

namespace ShapeEditor.Services;

/// 怪物详情文本，内容与 EnemyTool 的详情保持一致。
public static class MonsterDescriber
{
    private static readonly Dictionary<int, string> SkillTypeNames = new Dictionary<int, string>
    {
        { 3, "泡泡阵" },
        { 4, "Buff效果" },
        { 5, "碰撞效果" },
    };

    public static string SkillTypeName(int typeId)
    {
        return SkillTypeNames.TryGetValue(typeId, out string name) ? name : $"类型 {typeId}";
    }

    public static string Describe(Dictionary<string, string> monster, MonsterData data)
    {
        string kind = monster.Int("isBoss") != 0 ? "Boss" : "小怪";
        List<string> lines = new List<string>
        {
            $"{monster.Int("ID")}  {ConfigRecord.Show(monster.Text("name"))}",
            string.Empty,
            $"类别：{kind}    类型：{ConfigRecord.Show(monster.Text("type"))}",
            $"血量：{ConfigRecord.Show(monster.Text("blood"))}（每条 {ConfigRecord.Show(monster.Text("pieceBlood"))} 块血）",
            $"行为树：{ConfigRecord.Show(monster.Text("behaviorTree"))}",
            $"泡泡数：{RangeText(monster, "bombCountMin", "bombCountMax")}    "
                + $"威力：{RangeText(monster, "bombPowerMin", "bombPowerMax")}    "
                + $"速度：{RangeText(monster, "moveSpeedIndexMin", "moveSpeedIndexMax")}",
            $"局内掉落：{ConfigRecord.Show(monster.Text("drop"))}    探险经验：{ConfigRecord.Show(monster.Text("explore"))}",
            $"额外参数：{ConfigRecord.Show(monster.Text("args"))}",
            $"描述：{ConfigRecord.Show(monster.Text("des"))}",
            string.Empty,
        };

        List<int> skillIds = ConfigRecord.Ids(monster.Text("skills"));
        lines.Add($"技能（{skillIds.Count}）");
        if (skillIds.Count == 0)
        {
            lines.Add("  无");
        }

        foreach (int skillId in skillIds)
        {
            lines.AddRange(DescribeSkill(skillId, data));
            lines.Add(string.Empty);
        }

        return string.Join(Environment.NewLine, lines);
    }

    private static string RangeText(Dictionary<string, string> monster, string minKey, string maxKey)
    {
        string low = monster.Text(minKey);
        string high = monster.Text(maxKey);
        return low == high ? ConfigRecord.Show(low) : $"{ConfigRecord.Show(low)}~{ConfigRecord.Show(high)}";
    }

    public static List<string> DescribeSkill(int skillId, MonsterData data)
    {
        if (!data.Skills.TryGetValue(skillId, out Dictionary<string, string> skill))
        {
            return new List<string> { $"  [{skillId}] 技能表中不存在" };
        }

        int typeId = skill.Int("type");
        string typeName = SkillTypeName(typeId);
        string autoText = skill.Int("autoUse") != 0 ? "是" : "否";
        List<string> lines = new List<string>
        {
            $"  [{skillId}] {ConfigRecord.Show(skill.Text("name"))}",
            $"      类型：{typeName}    冷却：{ConfigRecord.Show(skill.Text("cd"))} ms    自动释放：{autoText}",
        };

        string args = skill.Text("args");
        string param = skill.Text("param");
        if (!string.IsNullOrWhiteSpace(skill.Text("des")))
        {
            lines.Add($"      备注：{skill.Text("des")}");
        }

        if (!string.IsNullOrWhiteSpace(args))
        {
            lines.Add($"      类型参数：{args}");
        }

        if ((typeId == 4 || typeId == 5) && !string.IsNullOrWhiteSpace(args))
        {
            int effectId = ConfigRecord.ParseInt(args.Split(',')[0]);
            string effectName = data.BuffNames.TryGetValue(effectId, out string buffName) ? buffName : "Buff表中无此ID";
            lines.Add($"      效果：{effectId} {effectName}");
        }

        if (!string.IsNullOrWhiteSpace(param))
        {
            lines.Add($"      通用参数：{param}");
        }

        if (!string.IsNullOrWhiteSpace(skill.Text("passive_param")))
        {
            lines.Add($"      被动参数：{skill.Text("passive_param")}");
        }

        if (!string.IsNullOrWhiteSpace(skill.Text("dotime")))
        {
            lines.Add($"      时间（前摇|释放|后摇）：{skill.Text("dotime")}");
        }

        if (ConfigRecord.Params(param).TryGetValue("shape", out string shapeText))
        {
            foreach (int shapeId in ConfigRecord.Ids(shapeText, ','))
            {
                lines.Add(DescribeShapeLine(shapeId, data));
            }
        }

        return lines;
    }

    private static string DescribeShapeLine(int shapeId, MonsterData data)
    {
        if (!data.Shapes.TryGetValue(shapeId, out Dictionary<string, string> shape))
        {
            return $"      阵型：{shapeId}（阵型表中不存在）";
        }

        return $"      阵型：{shapeId} {ConfigRecord.Show(shape.Text("des"))}，"
            + $"形状：{ConfigRecord.Show(shape.Text("col4"))}（{ConfigRecord.Show(shape.Text("res"))}）";
    }
}
