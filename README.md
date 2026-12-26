[text](<c:/Users/ritno/Downloads/济大组成CPU设计课设资料 (1).zip>) [text](c:/Users/ritno/Downloads/班级-姓名-学号-课程设计报告.docx) [text](<c:/Users/ritno/Downloads/8课程设计报告-教师下达任务用 -组成.docx>)# PinEase · 青松坐姿

面向校园伏案学习场景的纯前端坐姿检测平台。图像识别基于 `Google MediaPipe` 端侧模型，所有画面与记录均在本地浏览器处理和存储，数据不上传。

- 线上预览：<https://pinease.proletlib.xyz/>
- 源码仓库：<https://github.com/praxpur/PinEase-Course>

## 快速开始

> 运行前提：Node.js + `pnpm@10.15.0`；调用浏览器摄像头需在 `localhost` 或 `HTTPS` 安全上下文下访问。

```powershell
pnpm install
pnpm dev      # 本地开发预览
pnpm build    # 生产构建
pnpm preview  # 本地预览生产构建产物
```

## 文档目录

| 编号 | 文档 | 内容简介 | 状态 |
| --- | --- | --- | --- |
| 01 | [设计说明](./docs/01-设计说明.md) | 项目简介、特色、目录结构、Mermaid 数据流、技术栈、依赖与部署 | 已完成 |
| 02 | [团队贡献矩阵](./docs/02-团队贡献矩阵.md) | 团队成员与职责分工记录 | 已完成 |
| 03 | [开发日志](./docs/03-开发日志.md) | 融合源仓库 Git 演进、资源本地化分包与部署调优日志 | 已完成 |
| 04 | [AI 使用声明](./docs/04-AI使用声明.md) | AI 辅助工具与使用范围说明 | 已完成 |
| 05 | [智能体问答记录](./docs/05-智能体问答记录.md) | 与智能体的关键问答归档 | 已完成 |
| 06 | [测试记录](./docs/06-测试记录.md) | 实机评测数据（P01）、上游测试清单、当前分包构建与测速记录 | 已完成 |
| 07 | [素材来源表](./docs/07-素材来源表.md) | 字体、配色规范、模型与 SVG 素材来源及校验信息 | 已完成 |
| 08 | [开源协议](./docs/08-开源协议.md) | MIT-NC（MIT No Claude）授权条款与协议全文 | 已完成 |
| — | [项目演示文稿](./docs/PinEase-青松坐姿前端项目演示.pptx) | 课程汇报幻灯片（20 页） | 已完成 |

## 开源协议

本项目采用 **MIT-NC（MIT No Claude）** 协议授权，详见根目录 [LICENSE](./LICENSE) 与 [08-开源协议.md](./docs/08-开源协议.md)。
