namespace ShapeEditor.Models;

/// 连击倍率规则：连击数达到 MinCombo 时使用 Multiplier，直到下一条规则。
public sealed class ComboRule
{
    public ComboRule(int minCombo, double multiplier)
    {
        MinCombo = minCombo;
        Multiplier = multiplier;
    }

    public int MinCombo { get; }

    public double Multiplier { get; }
}
