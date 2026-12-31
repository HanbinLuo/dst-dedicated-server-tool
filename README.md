# 荒野营地 · 饥荒联机版 Windows 专服

Windows 饥荒联机版专用服务器开服工具，包含 SteamCMD 安装、一键部署、模组管理、本地网页控制台、手动暂停、同步存档和安全回滚。

## 让 AI 一句话完成部署

把下面这段话复制给能操作目标 Windows 电脑的 AI 助手。部署时，你需要在本机登录 Klei、输入令牌并确认防火墙提示。

> 请从 https://github.com/HanbinLuo/dst-dedicated-server-tool 拉取 Windows 饥荒联机版专服工具，阅读仓库中的 `skills/dst-dedicated-server/SKILL.md`，先检查已有存档和运行状态，确认可安全部署后打开 `一键部署.cmd`，引导我在 Klei 官网生成令牌并在本机安装窗口输入令牌和管理员 ID，完成 SteamCMD、服务端、模组和 Windows 防火墙安装，启动地表与洞穴并验证两个世界已连接。不要在聊天中索取或上传令牌、密码、管理员 ID、存档、日志或本机路径。

部署完成后，AI 应打开 `http://127.0.0.1:17888/`，并确认面板显示地表、洞穴已连接。

仓库只包含公开的程序、脚本、模组配置模板和部署说明。令牌、密码、管理员 ID、世界存档与日志都在本机生成，不应提交到 Git。

[世界预设与服务器模组](#世界预设与服务器模组) · [查看部署 Skill](skills/dst-dedicated-server/SKILL.md) · [下载 Windows 部署包](https://github.com/HanbinLuo/dst-dedicated-server-tool/archive/refs/heads/main.zip)

## 在另一台电脑部署

1. 在 Windows 10 或 11 的 64 位系统中解压整个压缩包，预留约 10 GB 空间。双击「一键部署.cmd」。如 Windows 将下载的脚本标记为来自 Internet，核实来源后可在压缩包属性中解除锁定，再重新解压。
2. 按提示在 [Klei 服务器管理页](https://accounts.klei.com/account/game/servers?game=DontStarveTogether) 用 Steam 登录并创建专服，将服务器令牌粘贴到本机窗口。录入管理员的 Klei ID，格式为 `KU_` 开头。可先回车，再在面板中填写。
3. 脚本生成随机房间密码和世界间通信密钥。首次安装从 Node.js 官网下载经过 SHA-256 校验的独立运行时，从 Steam 下载 SteamCMD、服务端 343050 和创意工坊 322330 的模组。下载中断后可以重新运行。
4. 根据提示选择是否允许 Windows 专用网络上的游戏入站连接。浏览器打开后，点击「启动服务器」。等待地表、洞穴均为「已连接」，再从游戏大厅按房间名搜索。首次启动和创意工坊更新可能需要几分钟。

## 世界预设与服务器模组

新建世界默认使用「荒野营地」预设，支持 **6 人合作生存**。地表和洞穴同时开放，关闭 PvP，最后一名玩家离开后自动暂停，保留最近 10 个存档快照。新地图随机生成。已有世界沿用本机配置和进度。

| 世界 | 主要规则 | 完整配置 |
| --- | --- | --- |
| 地表 | 标准生存，开启海洋，地图大小、季节长度和野火按游戏默认设置 | [世界生成与规则](preset/Master/leveldataoverride.lua) · [模组参数](preset/Master/modoverrides.lua) |
| 洞穴 | 标准洞穴，开启酸雨，不生成道路，地震频率使用游戏默认值 | [世界生成与规则](preset/Caves/leveldataoverride.lua) · [模组参数](preset/Caves/modoverrides.lua) |

两个世界都启用幽灵、幽灵理智损耗和复活生命上限惩罚，关闭绚丽之门复活。[房间模板](preset/cluster.ini.template)中的密码和世界通信密钥由安装器在本机随机生成。

### 已启用的 8 个模组

地表和洞穴使用相同的参数。下表版本来自核对时的本机安装文件。安装器按编号从 Steam 创意工坊下载，后续版本可能变化。点击编号可打开对应的创意工坊页面。

| 模组 | 创意工坊 ID | 核对版本 | 当前设置 |
| --- | --- | --- | --- |
| 史诗血量条 · Epic Healthbar | [1185229307](https://steamcommunity.com/sharedfiles/filedetails/?id=1185229307) | 105 | 血条目标设为史诗生物，开启阶段标记、伤害数字和伤害抗性显示，关闭全局血量与全局伤害数字 |
| 智能小木牌 · Smart Minisign | [1595631294](https://steamcommunity.com/sharedfiles/filedetails/?id=1595631294) | 1.1.8 | 自动绘制物品图案，允许换皮肤，冰箱和盐盒的小木牌关闭 |
| 攻击范围显示 · Display Attack Range | [2078243581](https://steamcommunity.com/sharedfiles/filedetails/?id=2078243581) | 1.5 | 生物锁定目标时显示命中范围，包含投射物，攻击提示为红色 |
| Show Me（中文） | [2287303119](https://steamcommunity.com/sharedfiles/filedetails/?id=2287303119) | 1.0.0 | 自动选择语言，高亮容器、地面和背包物品，显示燃料信息，关闭范围显示 |
| 虫洞标记 · Wormhole Marks | [362175979](https://steamcommunity.com/sharedfiles/filedetails/?id=362175979) | 1.4.5 | 标记配对虫洞，隐藏探索迷雾下的标记 |
| 全球定位 · Global Positions | [378160973](https://steamcommunity.com/sharedfiles/filedetails/?id=378160973) | 1.7.6 | 共享探图进度，显示玩家位置，允许地图标记，用木炭触发营火信号 |
| 更好的冰箱 · Better Ice Box（修复版） | [3858272865](https://steamcommunity.com/sharedfiles/filedetails/?id=3858272865) | 1.0.1 | 冰箱内食物恢复新鲜度，`icebox_freeze = "-5"` |
| 物品查找 · FinderMod | [786654500](https://steamcommunity.com/sharedfiles/filedetails/?id=786654500) | 1.14 | 手持物品或指向制作材料时，高亮附近含有该物品的容器 |

**一键部署**会根据新世界的模组设置生成下载清单。玩家加入时，按游戏提示下载或更新所需模组。可以在本机面板调整模组，保存并重启后生效。

**手动部署**可将[下载清单](preset/dedicated_server_mods_setup.lua)中的条目合并到服务端的 `mods/dedicated_server_mods_setup.lua`，再将上表链接的两份 `modoverrides.lua` 分别放入新世界的 `Master` 和 `Caves` 目录。下载清单决定获取哪些模组，各世界的配置决定启用哪些模组及其参数。修改已有世界前请保存关服并备份。

启动完成后，在面板确认地表和洞穴都显示「已连接」。使用原样预设时，两个世界各自的 `server_log.txt` 中应能找到表中全部 8 个编号对应的 `Loading mod: workshop-<编号>` 记录。

## 日常操作

专服根目录在 Windows 文档下的 `Klei\DoNotStarveTogether`。在文件资源管理器地址栏输入 `shell:Personal` 后打开该目录即可。

- `DedicatedServer\打开管理面板.cmd` 会启动本机网页服务并打开 [控制台](http://127.0.0.1:17888/)。面板只监听本机。关闭网页后，专服和面板继续运行。电脑重启后重新双击此文件，在面板开服。
- 在「服务器设置」修改人数、名称、密码、PvP、无人暂停和管理员。「查看当前密码」读取本机配置，20 秒后自动隐藏。点击「更换密码」并保存设置后，新密码才会生效。
- 「在线玩家」取自 Klei 大厅，约每 30 秒查询一次。大厅延迟时显示「待同步」。天数与季节来自最近存档。运行日志展示两个世界的启动、模组加载及连接事件。
- 使用开关启停模组，调节图标可编辑现有的简单参数。参数按游戏保存的字段名显示。新增模组填服务器模组的 Steam 创意工坊物品 ID 或链接，默认采用作者提供的参数。空参数表的模组仅提供开关。参数写入地表和洞穴，复杂嵌套 Lua 或两个世界配置不一致时，面板会保护原文件。
- 运行中「保存并重启」会断开玩家。脚本先下载所需模组，再通过游戏控制台保存两个世界。设置备份位于 `DedicatedServer\Backups`。启动后如遇模组兼容性问题，可关服停用对应模组后再启动。
- 「启动服务器.cmd」「保存并关服.cmd」可独立使用。需要更新时先保存关服，再运行「更新服务器.cmd」。管理器日志在 `DedicatedServer\control.log`，完整游戏日志在 `Cluster_1\Master\server_log.txt` 和 `Cluster_1\Caves\server_log.txt`。

## 手动暂停和存档快照

- 控制台的「暂停」同时冻结地表和洞穴的游戏时间，专服继续运行。「继续」恢复正常速度。开启无人暂停时，空服会等玩家加入再继续。重新开服后手动暂停解除。
- 在「存档快照」中点击「立即存档」，等待两个世界同步保存。列表按快照编号倒序显示，包含现实保存时间、游戏天数与季节。默认保留最近 10 个快照，手动存档、自动存档和关服存档共用这一上限。
- 选择「回滚」并核对日期和编号。运行中的专服会保存关服，在线玩家需要重新加入。面板将地表、洞穴和玩家数据一同恢复，再按操作前的开关服状态启动或保持关闭。房间设置和模组清单沿用当前配置。
- 每次回滚前，两个世界的存档会自动保存在 `DedicatedServer\Backups\rollback`。需要撤销回滚时，进入「存档快照」下方的「回滚前备份」，选择对应时间的「恢复备份」。这些备份独立于游戏的滚动快照，占用本地磁盘空间。

## 迁移已有进度

先在旧电脑保存关服。私下复制整个 `Cluster_1` 文件夹到新电脑的 `文档\Klei\DoNotStarveTogether`，确认地表、洞穴、配置文件和管理员名单齐全，再执行「一键部署.cmd」。已有同名目录时先另行备份。沿用现有世界时，脚本读取现有的模组清单。若采用新令牌，先在新电脑替换 `cluster_token.txt`。同一个世界只在一台电脑上运行。

房间密码、通信密钥、Klei 令牌、管理员 ID、日志与实际存档只保存在部署目录。分享代码时使用此模板包，避免把部署目录或备份一起打包。

## 网络与端口

地表使用 UDP 10999，洞穴使用 UDP 11000，两个世界通过本机 127.0.0.1 的 10888 通信。有公网 IPv4 且需要路由器端口映射时，将两个游戏 UDP 端口转发至开服电脑。17888 是本机管理页面，仅供本机浏览器使用。
