# pikko 本地广告采集与中文解读

**[下载本地版 ZIP](https://github.com/Journey-0210/pikko/archive/refs/heads/main.zip)**

Windows 电脑即可使用。素材、来源、分类和解读缓存保存在各自电脑上。手动收藏只需安装浏览器插件，自动采集使用 BigSpy 脚本。

## 已经在用 pikko

新版资料库支持按产品、竞品、月份和平台查看素材，可以切换网格和列表。旧库中尚未归属产品的文件夹和素材，可在左上角的「产品」菜单选择「待整理」查看。

把 ZIP 解压到临时目录。在原来的工作目录打开本机 AI，把新解压目录的位置告诉它，再发这句话。

> 帮我更新本地版，保留原来的竞品、资料库和安装位置。先备份再更新，检查后告诉我怎样重新加载插件。

更新前先结束正在运行的采集任务。保留原扩展目录和浏览器，更新代码后在浏览器扩展管理页重新加载 pikko。核对扩展 ID 和原资料库，继续使用原来的 `config.json`、`machine.json`、历史去重和缓存。升级本身不会启动采集。

## 第一次使用

1. 把 ZIP 完整解压到固定目录，双击 **开始使用.cmd**，填写竞品和市场。
2. 向导会让本机 AI 检查 Node.js、ego-browser、FFmpeg，协助安装插件。按提示登录自己的 BigSpy、授权本机 AdVault 目录，先做一个品牌的小批次试跑。
3. 需要中文解读时，在本机登录有相应模型权限的 Codex CLI。没有 CLI 时，在能运行本机命令的 AI 中打开项目文件夹，说“开始”继续安装。

## 日常使用与 token

告诉本机 AI **“按当前配置收一轮广告”**。它会运行 `automation/Start-BigSpy.cmd --no-pause`，等待并核验本轮结果。也可以双击该脚本，停止用 `automation/Stop-BigSpy.cmd`。

- 搜索、翻页和下载由固定脚本完成，模型调用为零。
- GPT-6-Luna 批量写「中文大意」与「广告纲要」。命中缓存直接复用。文案不足时使用缩略图或视频抽帧。
- GPT-6.2 Sol（低推理） 每轮最多抽查一次。新素材在插件备注里看解读；复用素材的解读和实际用量在本轮报告里。
- 解读会把截短的广告文案或画面发到运行者登录的 Codex 服务。首次设置、解读和抽查会使用个人额度。模型不可用时保留广告并记录待处理项。

如需进一步节省，可以让 AI 在备份配置后关闭最终抽查，或关闭中文解读。配置项分别为 `finalOutlineReview` 和 `chineseOutlines`。摘要见 `automation/last-result.txt`，报告位置见 `automation/last-run.json`。

[团队使用指南](docs/TEAM_GUIDE.md) · [Agent 操作手册](docs/AGENT_PLAYBOOK.md) · [版本说明](docs/RELEASE_NOTES.md)
