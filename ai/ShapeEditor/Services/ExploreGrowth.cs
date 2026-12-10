using System.Collections.Generic;
using System.Linq;
using ShapeEditor.Models;

namespace ShapeEditor.Services;

/// 探险成长计算：经验、局数来自 UserExplore 配置，连击伤害按连击倍率规则计算。
public static class ExploreGrowth
{
    public const int DefaultPerGameExp = 200;
    public const int MinCombo = 2;

    public static List<ComboRule> DefaultComboRules()
    {
        return new List<ComboRule>
        {
            new ComboRule(2, 0.5),
            new ComboRule(3, 1),
            new ComboRule(5, 3),
            new ComboRule(10, 4),
            new ComboRule(15, 5),
            new ComboRule(20, 6),
            new ComboRule(50, 7),
        };
    }

    public static List<ExploreLevel> Build(List<Dictionary<string, string>> userExplore, long perGameExp)
    {
        List<ExploreLevel> levels = new List<ExploreLevel>();
        long totalExp = 0;
        foreach (Dictionary<string, string> row in userExplore.OrderBy(r => r.Int("ID")))
        {
            long exp = row.Int("exp");
            totalExp += exp;
            levels.Add(new ExploreLevel
            {
                Level = row.Int("ID"),
                Exp = exp,
                TotalExp = totalExp,
                PerGameExp = perGameExp,
                NeedGames = CeilDivide(exp, perGameExp),
                TotalGames = CeilDivide(totalExp, perGameExp),
                BaseDamage = row.Int("attack"),
            });
        }

        return levels;
    }

    public static double ComboMultiplier(IEnumerable<ComboRule> rules, int comboCount)
    {
        ComboRule rule = rules
            .Where(r => r.MinCombo <= comboCount)
            .OrderByDescending(r => r.MinCombo)
            .FirstOrDefault();
        return rule?.Multiplier ?? 0;
    }

    /// 连击伤害 = 基础伤害 × 倍率 × 连击系数。连击数小于 2 时没有连击伤害。
    public static double ComboDamage(long baseDamage, int hits, int comboCount, IEnumerable<ComboRule> rules)
    {
        return comboCount < MinCombo ? 0 : baseDamage * hits * ComboMultiplier(rules, comboCount);
    }

    private static long CeilDivide(long value, long divisor)
    {
        return divisor <= 0 ? 0 : (value + divisor - 1) / divisor;
    }
}
