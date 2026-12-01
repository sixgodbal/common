# Ark Image Proxy

把火山方舟（Volcengine Ark）的图片接口包装成本地 OpenAI 兼容接口，供 OpenCode 的
`generate_image` 工具直接调用。

- 入站：`POST http://127.0.0.1:8790/v1/images/generations`
- 出站：`POST https://ark.cn-beijing.volces.com/api/v3/images/generations`
- 其它路径（`/chat/completions`、`/responses`、`/models` 等）原样透传，便于把整个
  provider 的 `baseURL` 指到本代理。
- 无第三方依赖，只需要 Node.js 18+。

## 启动 / 停止

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File "D:\Sixgod\MyGit\common\ai\sweet_res_material\ark_image_proxy\start.ps1"
powershell -NoProfile -ExecutionPolicy Bypass -File "D:\Sixgod\MyGit\common\ai\sweet_res_material\ark_image_proxy\stop.ps1"
```

默认监听 `127.0.0.1:8790`。启动脚本是后台运行（无窗口），PID 写入 `logs\proxy.pid`。

检查状态：

```powershell
Invoke-RestMethod http://127.0.0.1:8790/health
```

## OpenCode 配置

`~/.config/opencode/opencode.jsonc` 中图片模型这样配（当前已配好）。实际做法是把**整个 ark provider** 的
`baseURL` 指到代理，代理会把聊天等非图片请求原样透传；图片模型再加 `low/medium/high` 三个尺寸变体：

```jsonc
"ark": {
  "package": "@opencode/ai/providers/openai-compatible",
  "settings": {
    "baseURL": "http://127.0.0.1:8790/v1",
    "apiKey": "ark-..."
  },
  "models": {
    "doubao-seedream-5-5": {
      "modelID": "doubao-seedream-5-5-261028",
      "name": "Doubao Seedream 5.5",
      "type": "image",
      "variants": [
        { "id": "low", "body": { "size": "1K" } },
        { "id": "medium", "body": { "size": "1.5K" } },
        { "id": "high", "body": { "size": "2K" } }
      ]
    }
  }
},
"experimental": { "image_generate": { "model": "ark/doubao-seedream-5-5#high" } }
```

模型引用：`ark/doubao-seedream-5-5#high`。

`/images/edits` 也已支持：OpenCode 带参考图时发来的 `multipart/form-data`
（`image` / `image[]` 文件字段）会被解析并转成 `data:<mime>;base64,...`，
写入方舟的 `image` 字段再转发到 `/images/generations`；多张参考图会变成
`image` 数组。JSON 形式的 `input_references`、`images`、`image[]` 同样会转换。
方舟只接受 URL 或 data URL，裸 base64 会被判为非法 URL。

Seedream 5.5 支持的分辨率档位是 `1K` / `1.5K` / `2K`（官方文档没有 4K 档），所以
`#low` = 1K、`#medium` = 1.5K、`#high` = 2K。Seedream 4.0 支持 `1K` / `2K` / `4K`，
配置里它的 `#high` 为 4K。

代理会把 OpenCode 发来的模型别名映射成方舟的正式模型 ID：

| OpenCode 模型 | 方舟模型 |
| --- | --- |
| `doubao-seedream-5-5` | `doubao-seedream-5-5-261028` |
| `doubao-seedream-4-0` | `doubao-seedream-4-0-20260415` |

OpenAI 客户端常带、但方舟不认识的字段（`quality`、`n`、`background`、`output_format` 等）
会被丢弃；`quality` 会作为 `size` 的兜底（Seedream 5.5：low→1K, medium→1.5K,
high→2K；Seedream 4.0：low→1K, medium→2K, high→4K）。
请求 `response_format: "b64_json"` 时，代理会先让方舟返回 URL，再下载并转成 base64。

## API Key

按以下顺序读取：

1. `ARK_API_KEY` 环境变量
2. `~/.config/opencode/ark.key`（默认，已有）

## 配置项（环境变量）

| 变量 | 默认值 |
| --- | --- |
| `ARK_PROXY_PORT` | `8790` |
| `ARK_PROXY_HOST` | `127.0.0.1` |
| `ARK_BASE_URL` | `https://ark.cn-beijing.volces.com/api/v3` |
| `ARK_KEY_FILE` | `~/.config/opencode/ark.key` |
| `ARK_PROXY_IMAGE_TIMEOUT_MS` | `600000` |
| `ARK_PROXY_TIMEOUT_MS` | `600000`（透传请求） |

## 直接测试（不经过 OpenCode）

```powershell
$body = @{
  model = "doubao-seedream-5-5"
  prompt = "a small yellow star icon on white"
  size = "1K"
  response_format = "url"
} | ConvertTo-Json -Compress

Invoke-RestMethod -Uri "http://127.0.0.1:8790/v1/images/generations" `
  -Method Post -ContentType "application/json" `
  -Body ([Text.Encoding]::UTF8.GetBytes($body))
```

## 日志

`logs\ark_proxy.log`，按 JSON 摘要记录模型、尺寸、耗时、错误；不记录 API Key 和完整
prompt 内容（只记长度）。超过 5 MB 自动轮转为 `.1`。

## 开机自启（可选）

一条命令安装 / 卸载登录自启（写入当前用户的 Startup 目录，不需要管理员权限）：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File "D:\Sixgod\MyGit\common\ai\sweet_res_material\ark_image_proxy\install_autostart.ps1"
powershell -NoProfile -ExecutionPolicy Bypass -File "D:\Sixgod\MyGit\common\ai\sweet_res_material\ark_image_proxy\uninstall_autostart.ps1"
```

也可以手动在 `shell:startup` 放快捷方式，目标填：

```text
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "D:\Sixgod\MyGit\common\ai\sweet_res_material\ark_image_proxy\start.ps1"
```

或用计划任务：

```powershell
schtasks /Create /SC ONLOGON /TN "ArkImageProxy" /TR "powershell.exe -NoProfile -ExecutionPolicy Bypass -File \"D:\Sixgod\MyGit\common\ai\sweet_res_material\ark_image_proxy\start.ps1\"" /F
```
