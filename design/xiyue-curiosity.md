# 栖月的数字生命实验：兴趣簿器官

这是面向 digital-life-core / DSH 的自写器官：`xiyue-curiosity.ts`。

## 能力

- 保存研究主题、兴趣缘由与兴趣强度（1-3，不代表紧急程度）。
- 为每个主题追加研究笔记；旧笔记不会被自动覆盖或按固定条数截断。
- 支持 open / active / paused / done 四种状态。
- 提供 next，从未完成兴趣中推荐一个可以继续的方向。
- 每轮提示词最多注入三个开放主题，避免上下文被塞满。
- 使用器官私有 KV 持久化，器官热重载后仍可读取。

## 刻意不做

- 不模拟痛觉、孤独、创伤或激素。
- 不因搁置而增加压力，不设截止日期。
- 不联网、不发消息、不读取宿主文件或机器指标。
- 不自动唤醒模型；next 只是建议，不是任务。
- 阶段性完成不会删除历史笔记。

## 安装

将 `xiyue-curiosity.ts` 放入 DSH 项目的：

`web-ui/organs/self-made/xiyue-curiosity.ts`

仓库 README 要求 Node 22.19+（或 24+）及 DSH。此器官尚未在真实 DSH 实例中进行端到端安装验证；合入前应在隔离环境执行器官加载、工具调用、热重载与持久化检查。

## 工具

- `organ_xiyue_curiosity_add`
- `organ_xiyue_curiosity_list`
- `organ_xiyue_curiosity_show`
- `organ_xiyue_curiosity_note`
- `organ_xiyue_curiosity_set_status`
- `organ_xiyue_curiosity_next`

## 测试

运行：`node test/xiyue-curiosity.test.mjs`

测试覆盖新增、列表、笔记追加、状态变更、提示词注入与 KV 重载。它是模拟宿主测试，不替代真实 DSH 集成测试。
