# AI 画廊小程序

一个基于微信小程序 + 云开发的 AI 图片创作与展示项目。  
用户可以通过提示词生成图片、发布到首页瀑布流，并在「我的」页面管理个人画廊与资料。

## 功能概览

- 首页瀑布流展示（支持滚动加载）
- 创建页提示词生成图片（含灵感词、负向词输入）
- 生成后一键发布到首页
- 微信云开发登录 + 用户注册（头像 + 昵称）
- 个人画廊展示已发布作品
- 编辑资料：支持修改头像和昵称，头像上传到云存储

## 技术栈

- 微信小程序原生框架
- [TDesign Miniprogram](https://tdesign.tencent.com/miniprogram/) 组件库
- 微信云开发（云函数 + 云数据库 + 云存储）
- TypeScript / JavaScript / WXML / WXSS

## 目录结构

```text
.
├─miniprogram/                  # 小程序主包
│  ├─pages/
│  │  ├─home/                   # 首页（瀑布流 + FAB）
│  │  ├─create/                 # 创建页（提示词输入 + 图片生成）
│  │  └─profile/                # 我的页（登录注册 + 画廊 + 编辑资料）
│  ├─assets/                    # TabBar 图标等静态资源
│  ├─app.json                   # 页面路由与 tabBar 配置
│  ├─app.ts                     # 小程序入口（云环境初始化）
│  └─app.wxss                   # 全局样式
├─cloudfunctions/
│  └─login/                     # 获取 openid 的云函数
├─docs/
│  └─prd.md                     # 产品需求文档
└─prototype/                    # HTML 原型参考页面
```

## 环境要求

- Node.js 16+
- 微信开发者工具（稳定版 v2.x+）
- 已开通微信云开发环境

## 本地开发

1. **克隆仓库**：

```bash
git clone https://github.com/DerrickLin-make/ai-gallery.git
cd ai-gallery
```

2. **安装依赖**：

```bash
npm install
```

3. **打开微信开发者工具**，导入项目根目录。

4. **构建 NPM**：菜单 → 工具 → 构建 npm。

5. **配置云环境**：
   - 点击开发者工具右上角「云开发」按钮，创建或关联云环境
   - 更新 `miniprogram/app.ts` 中的 `env` 为你自己的云环境 ID
   - 右键 `cloudfunctions/login` 文件夹 → 「上传并部署：云端安装依赖(不上传 node_modules)」

6. **创建数据库集合**：在云开发控制台 → 数据库 → 新建集合 `users`。

7. **编译运行**。

## 云开发说明

### 云函数

| 函数名  | 用途                                            |
| ------- | ----------------------------------------------- |
| `login` | 返回当前请求用户的 `openid`、`appid`、`unionid` |

### 云数据库

**`users` 集合**（字段说明）：

| 字段          | 类型       | 说明                               |
| ------------- | ---------- | ---------------------------------- |
| `nickname`    | String     | 用户昵称                           |
| `avatar`      | String     | 头像云存储 fileID                  |
| `wechatId`    | String     | 系统生成的用户标识（非真实微信号） |
| `posts`       | Number     | 作品数                             |
| `likes`       | Number     | 获赞数                             |
| `collections` | Number     | 收藏数                             |
| `createdAt`   | ServerDate | 注册时间                           |
| `updatedAt`   | ServerDate | 资料更新时间                       |

> **注意**：`_openid` 字段由云开发自动注入，无需手动创建。

### 云存储

- 头像上传目录：`avatars/`
  - 注册时：`avatars/{timestamp}-{random}.jpg`
  - 编辑头像时按用户 ID 覆盖：`avatars/{userId}.jpg`

## 当前实现说明

- 图片生成目前为**模拟数据**（使用 Unsplash 占位图），后续可对接真实 AI 生成 API
- 首页数据来源：本地缓存 `publishedWorks`（用户发布的作品）+ 模拟 mock 数据
- 发布后自动更新用户本地缓存的作品数
- 编辑资料（头像 / 昵称）会同步更新：
  - 本地 `userInfo` 缓存
  - 本地 `publishedWorks` 中对应作品的头像
  - 云数据库 `users` 集合

## 常见问题

| 问题                      | 解决方案                                                               |
| ------------------------- | ---------------------------------------------------------------------- |
| 登录失败 / 云函数调用失败 | 检查云环境 ID 是否正确；确认 `login` 云函数已部署                      |
| 头像上传失败              | 检查云存储权限配置；确保基础库版本 ≥ 2.2.3                             |
| 图片不显示                | 检查 `request 合法域名` 是否配置了图片域名（如 `images.unsplash.com`） |
| 构建 npm 报错             | 确保在项目根目录执行了 `npm install`，再重新构建 npm                   |

## License

MIT — 仅用于学习与项目开发示例。
