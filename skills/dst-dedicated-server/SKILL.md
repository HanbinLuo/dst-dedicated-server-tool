---
name: dst-dedicated-server
description: 在 Windows 上部署、启动和检查饥荒联机版专用服务器，协助用户在本机配置 Klei 令牌、管理员、SteamCMD、创意工坊模组和地表与洞穴。
---

# Windows 饥荒联机版专服

## 部署

1. 使用 Windows 的 MyDocuments 已知文件夹定位文档目录，检查其下的 `Klei\DoNotStarveTogether\DedicatedServer` 和 `Cluster_1`，并检查面板及专服进程。已有世界先向用户说明状态。保留原有进度、配置和手动暂停状态，避免重复开服。用户要求升级时，先保存关服并备份整个世界。
2. 在部署目录以外的本地目录使用完整仓库。若只安装了本 Skill，从 https://github.com/HanbinLuo/dst-dedicated-server-tool 克隆仓库，确认根目录含 `一键部署.cmd`、`install.ps1`、`panel` 和 `preset`。检查安装脚本，确认有约 10 GB 可用空间。先运行 `powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\install.ps1 -Check`，查看可用的本地来源和预设模组缓存。
3. 在用户可操作的窗口从仓库根目录运行 `一键部署.cmd`。请用户在 [Klei 服务器管理页](https://accounts.klei.com/account/game/servers?game=DontStarveTogether) 登录并创建专服，把配置包 ZIP 或令牌 TXT 的路径填入安装窗口，或回车后在隐藏输入处粘贴令牌。已有本机令牌时保留原文件。安装器会写入 `Cluster_1\cluster_token.txt`。管理员 ID 以 `KU_` 开头，可在本机用逗号或空格分隔多个 ID，或留空稍后在面板填写。仅按用户指定的名单授权。可在「在线玩家」按 Klei ID 核对身份，再到「服务器设置」确认管理员变更。无需在聊天中展示 ID。
4. 优先复用已安装的独立专服，或 Steam 库中的游戏 322330、专服工具 343050 和创意工坊缓存。缺文件时说明可先在 Steam 安装或订阅，也可以让安装器自动下载 SteamCMD。用户明确要求不用 SteamCMD 时，运行 `install.ps1 -Source Local`，补齐本地文件后重试。等待 Node.js 校验和文件同步。出现错误先核对失败环节，修复后可重试。按用户的网络需求放行 Windows 专用网络 UDP 10999 和 11000，由用户处理系统提权提示。保留管理面板仅监听本机的设置。
5. 打开 [本机面板](http://127.0.0.1:17888/)，确认没有运行中的世界后点击「启动服务器」。下次可直接运行安装目录的 `打开管理面板.cmd`。

## 验收和维护

- 查询 `GET http://127.0.0.1:17888/api/status`，只展示必要的状态字段。等待 `ready` 为真、`Master` 与 `Caves` 均为「已连接」、`status` 为「运行中」。使用仓库原始预设新建世界时，核对 `preset/dedicated_server_mods_setup.lua` 的 8 个编号与两个世界的 `modoverrides.lua` 已启用项一致，并分别检查面板返回的 `worlds[].mods` 是否包含所有编号。已有或自定义世界按其实际启用项检查，保留用户的模组选择。无人自动暂停属于正常状态。
- 若启动失败，检查两个世界各自的 `server_log.txt`，区分账号验证、模组加载和世界连接问题。只汇报脱敏后的错误摘要。本机连接成功无法证明公网连通。
- 在游戏内手动保存时，引导管理员在远程控制台执行一次 `c_save()`，核实面板里的成对快照编号递增。游戏暂停时可用面板「立即存档」。自动保存按游戏日触发。
- 更新已启用的模组时，先用「检查更新」对比暂存文件，说明具体变更及重启影响。应用后核实两世界状态和模组清单。仅检查更新时不要替换正式文件。
- 保存关服后再迁移。同一个世界同时只在一台电脑运行。回滚前确认快照和用户意图，核实已保存回滚前备份。
- 令牌、密码、通信密钥、管理员 ID、Steam 凭据均在本机处理。不要让用户在聊天中粘贴这些信息。不要提交或上传这些信息、个人路径、存档、日志或备份。
