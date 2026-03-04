# AI 画廊小程序

基于微信小程序 + 微信云开发实现的 AI 图片生成与展示项目。  
用户可以输入提示词生成图片、发布到首页瀑布流、在详情页点赞/收藏，并在个人页管理自己的作品与资料。

## 功能概览

- 首页瀑布流展示已发布作品（支持下拉加载更多）
- 创建页调用阿里云百炼文生图模型生成图片
- 生成后一键发布到云数据库与云存储
- 作品详情弹窗展示完整提示词
- 点赞/收藏支持 Toggle（同一用户对同一作品再次点击即取消）
- 个人页展示作品数量、获赞数量、收藏数量
- 支持编辑资料（昵称、头像）
- 头像按用户 ID 命名并上传到云存储 `/avatars` 目录

## 技术栈

- 微信小程序原生（WXML / WXSS / JS / TS）
- 微信云开发
  - 云函数：`login`、`imageGen`
  - 云数据库：`users`、`images`、`likes`、`collects`
  - 云存储：头像与图片文件
- TDesign Miniprogram 组件库
- 阿里云百炼 DashScope 图像生成接口（当前模型：`wan2.6-image`）

## 目录结构

```text
.
├─ miniprogram/
│  ├─ pages/
│  │  ├─ home/          # 首页瀑布流 + 详情弹窗 + 点赞收藏
│  │  ├─ create/        # 提示词输入 + 图片生成 + 发布
│  │  └─ profile/       # 个人页 + 编辑资料 + 我的画廊
│  ├─ assets/           # 图标与静态资源
│  ├─ app.ts            # 小程序入口（云环境初始化）
│  └─ app.json
├─ cloudfunctions/
│  ├─ login/            # 获取 openid
│  └─ imageGen/         # submit/poll/publish/like/collect/cleanupInteractions
├─ docs/
│  └─ qwen-wx.md
└─ prototype/           # 原型参考页面
```

## 云函数说明

### `login`

- 返回当前用户 `openid/appid/unionid`

### `imageGen`

支持以下 `action`：

- `submit`：提交生成任务（返回 `taskId`）
- `poll`：轮询任务状态并获取图片 URL
- `publish`：发布作品到 `images` 集合并更新用户作品数
- `like`：点赞/取消点赞（toggle）
- `collect`：收藏/取消收藏（toggle）
- `cleanupInteractions`：清理历史重复点赞/收藏并重算计数

## 数据库设计（核心字段）

### `users`

- `nickname`：昵称
- `avatar`：头像 fileID
- `wechatId`：系统内用户标识
- `posts`：作品数
- `likes`：获赞数
- `collections`：收藏数
- `createdAt` / `updatedAt`

### `images`

- `imageUrl`：图片 fileID
- `prompt` / `negativePrompt`
- `nickname` / `avatar`
- `ownerOpenid` / `ownerUserId`
- `likeCount` / `collectCount`
- `createdAt`

### `likes` / `collects`

- `imageId`
- `ownerOpenid`（兼容历史 `_openid` 记录）
- `createdAt`

## 快速开始

1. 克隆并安装依赖

```bash
git clone https://github.com/DerrickLin-make/ai-gallery.git
cd ai-gallery
npm install
```

2. 微信开发者工具导入项目根目录，执行“工具 -> 构建 npm”

3. 配置云环境

- 修改 `miniprogram/app.ts` 中 `wx.cloud.init({ env: 'xxx' })`
- 在开发者工具中开通并绑定同一云环境

4. 部署云函数

- 右键 `cloudfunctions/login` -> 上传并部署（云端安装依赖）
- 右键 `cloudfunctions/imageGen` -> 上传并部署（云端安装依赖）

5. 创建数据库集合

- `users`
- `images`
- `likes`
- `collects`

6. 配置云函数环境变量（`imageGen`）

- `DASHSCOPE_API_KEY`：百炼 API Key（必填）
- `CLEANUP_SECRET`：清理接口密钥（可选，建议配置）

## 图像生成模型

当前代码中提交任务的模型为：

- `wan2.6-image`（万相 2.6 图像生成）

位置：`cloudfunctions/imageGen/index.js` -> `handleSubmit` -> `requestBody.model`

## 交互逻辑说明

- 点赞/收藏为单用户单作品唯一关系
- 首次点击：新增记录并计数 +1
- 再次点击：删除记录并计数 -1
- 前端采用乐观更新，失败自动回滚，减少点击延迟感

## 清理历史重复点赞/收藏（可选）

如果历史数据里存在重复点赞/收藏，可调用：

- 云函数：`imageGen`
- 参数示例：

```json
{
  "action": "cleanupInteractions",
  "fullRecount": true,
  "secret": "你的CLEANUP_SECRET"
}
```

注意：请在“云端测试”执行，不要只在本地调试控制台执行。

## 常见问题

- 生成任务长时间无响应
  - 检查 `DASHSCOPE_API_KEY` 是否正确
  - 检查云函数日志中是否有参数校验错误
  - 检查网络与百炼接口响应耗时
- 点赞/收藏无法取消
  - 确认已部署最新 `imageGen` 云函数
  - 必要时执行一次 `cleanupInteractions`
- 我的画廊为空但统计有数量
  - 检查 `images` 集合中 `ownerOpenid/ownerUserId` 字段是否完整
  - 检查个人页查询条件是否与发布字段一致

## 开源协议

MIT License
