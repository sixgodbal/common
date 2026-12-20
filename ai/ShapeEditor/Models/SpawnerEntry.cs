namespace ShapeEditor.Models;

/// Spawner 中配置的一组怪物：固定怪物，或随机池中的候选怪物。
public sealed class SpawnerEntry
{
    public int MonsterId { get; init; }

    public int Count { get; init; }

    public bool Random { get; init; }

    public int Weight { get; init; }
}
