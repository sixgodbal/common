namespace ShapeEditor.Models;

/// 探险成长的一行：某个等级的经验、局数和基础伤害。
public sealed class ExploreLevel
{
    public int Level { get; init; }

    public long Exp { get; init; }

    public long TotalExp { get; init; }

    public long PerGameExp { get; init; }

    public long NeedGames { get; init; }

    public long TotalGames { get; init; }

    public long BaseDamage { get; init; }
}
