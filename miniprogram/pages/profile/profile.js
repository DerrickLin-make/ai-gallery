// pages/profile/profile.js
import Toast from 'tdesign-miniprogram/toast/index';

Page({
  data: {
    statusBarHeight: 20,
    isLogin: false, 
    userInfo: {
      nickname: '',
      avatar: '',
      wechatId: '',
      posts: 0,
      likes: 0,
      collections: 0
    },
    gallery: [],
    
    // Login & Reg state
    isLoggingIn: false,
    showRegisterModal: false,
    isRegistering: false,
    pendingOpenid: '',
    showEditModal: false,
    isUpdatingProfile: false,
    
    // Temp reg data
    registerTempAvatar: 'https://mmbiz.qpic.cn/mmbiz/icTdbqWNOwNRna42FI242Lcia07jQodd2FJGIYQfG0LAJGFxM4FbnQP6yfMxBgJ0F3YRqJCJ1aPAK2dQagdusBZg/0',
    registerTempNickname: '',
    hasUploadedAvatar: false,
    editTempAvatar: '',
    editTempNickname: '',
    hasEditAvatarChanged: false,
    registerConfirmBtn: {
      content: '保存',
      theme: 'primary',
      loading: false,
    },
    editConfirmBtn: {
      content: '保存',
      theme: 'primary',
      loading: false,
    },
  },
  db: null,

  onLoad(options) {
    const sysInfo = wx.getSystemInfoSync();
    this.setData({
      statusBarHeight: sysInfo.statusBarHeight
    });
    
    // Check local storage for session
    this.checkLoginStatus();
  },

  onShow() {
    const tabBar = this.getTabBar && this.getTabBar();
    if (tabBar && typeof tabBar.init === 'function') {
      tabBar.init();
    }
    this.checkLoginStatus();
  },
  
  checkLoginStatus() {
    const userInfo = wx.getStorageSync('userInfo');
    if (userInfo && (userInfo._openid || userInfo.wechatId || userInfo._id)) {
      this.setData({ isLogin: true, userInfo });
      if (userInfo._openid) {
        this.fetchUserGallery(userInfo._openid, userInfo);
      } else {
        this.ensureUserOpenid(userInfo).then((nextUserInfo) => {
          const resolvedUser = nextUserInfo || userInfo;
          const resolvedId = resolvedUser._openid || resolvedUser._id || resolvedUser.wechatId || '';
          this.fetchUserGallery(resolvedId, resolvedUser);
        });
      }
      return;
    }
    this.setData({
      isLogin: false,
      userInfo: {
        nickname: '',
        avatar: '',
        wechatId: '',
        posts: 0,
        likes: 0,
        collections: 0,
      },
      gallery: [],
      showEditModal: false,
      isUpdatingProfile: false,
      editTempAvatar: '',
      editTempNickname: '',
      hasEditAvatarChanged: false,
    });
  },

  getDatabase() {
    if (!wx.cloud || typeof wx.cloud.database !== 'function') {
      return null;
    }
    if (!this.db) {
      this.db = wx.cloud.database();
    }
    return this.db;
  },

  setRegistering(isRegistering) {
    this.setData({
      isRegistering,
      registerConfirmBtn: {
        ...this.data.registerConfirmBtn,
        loading: isRegistering,
      },
    });
  },

  setEditingProfile(isUpdatingProfile) {
    this.setData({
      isUpdatingProfile,
      editConfirmBtn: {
        ...this.data.editConfirmBtn,
        loading: isUpdatingProfile,
      },
    });
  },

  getCurrentUserId() {
    const userInfo = this.data.userInfo || {};
    return userInfo._openid || userInfo._id || userInfo.wechatId || '';
  },

  async ensureUserOpenid(userInfo) {
    if (!userInfo || userInfo._openid) return userInfo;
    if (!wx.cloud || typeof wx.cloud.callFunction !== 'function') return userInfo;
    try {
      const res = await wx.cloud.callFunction({ name: 'login' });
      const openid = res && res.result ? res.result.openid : '';
      if (!openid) return userInfo;
      const nextUserInfo = {
        ...userInfo,
        _openid: openid,
      };
      wx.setStorageSync('userInfo', nextUserInfo);
      this.setData({ userInfo: nextUserInfo });
      return nextUserInfo;
    } catch (err) {
      console.error('ensureUserOpenid error:', err);
      return userInfo;
    }
  },

  getUserIdCandidates(userId, userInfo = {}) {
    const candidates = [
      userId,
      userInfo._openid,
      userInfo._id,
      userInfo.wechatId,
    ].filter((item) => typeof item === 'string' && item.trim());
    return Array.from(new Set(candidates.map((item) => item.trim())));
  },

  mapGalleryItems(items) {
    return (items || [])
      .map((item) => ({
        imageUrl: item.imageUrl || item.imageSrc || '',
        prompt: item.prompt || item.desc || '',
        _id: item._id || item.id || item.imageUrl || item.imageSrc || '',
      }))
      .filter((item) => !!item.imageUrl);
  },

  getLocalGallery(userInfo = {}, userId = '') {
    const works = wx.getStorageSync('publishedWorks') || [];
    if (!works.length) return [];
    const candidateIds = this.getUserIdCandidates(userId, userInfo);
    if (!candidateIds.length) return [];
    const toTimestamp = (value) => {
      if (typeof value === 'number') return value;
      const ts = new Date(value).getTime();
      return Number.isFinite(ts) ? ts : 0;
    };
    const filtered = works
      .filter((item) => candidateIds.includes(item.ownerId))
      .sort((a, b) => toTimestamp(b.createdAt) - toTimestamp(a.createdAt));
    return this.mapGalleryItems(filtered);
  },

  syncPublishedWorksProfile(ownerId, profile) {
    const publishedWorks = wx.getStorageSync('publishedWorks') || [];
    if (!publishedWorks.length) return;

    let changed = false;
    const nextWorks = publishedWorks.map((item) => {
      if (item.ownerId !== ownerId) {
        return item;
      }
      const nextItem = { ...item };
      if (profile.avatar && item.avatar !== profile.avatar) {
        nextItem.avatar = profile.avatar;
      }
      if (profile.nickname && item.username !== profile.nickname) {
        nextItem.username = profile.nickname;
      }
      if (nextItem.avatar === item.avatar && nextItem.username === item.username) {
        return item;
      }
      changed = true;
      return nextItem;
    });

    if (changed) {
      wx.setStorageSync('publishedWorks', nextWorks);
    }
  },

  login() {
    if (this.data.isLoggingIn) return;

    if (!wx.cloud || typeof wx.cloud.callFunction !== 'function') {
      this.showError('当前基础库不支持云能力');
      return;
    }

    const db = this.getDatabase();
    if (!db) {
      this.showError('云数据库未初始化');
      return;
    }

    this.setData({ isLoggingIn: true });

    wx.cloud.callFunction({
      name: 'login',
      success: res => {
        const openid = res.result.openid;
        if (!openid) {
          this.showError('登录失败：无法获取微信信息');
          this.setData({ isLoggingIn: false });
          return;
        }

        // Check if user exists in our DB
        db.collection('users').where({
          _openid: openid
        }).get().then(dbRes => {
          this.setData({ isLoggingIn: false });
          
          if (dbRes.data && dbRes.data.length > 0) {
            // User exists, log them in
            const user = dbRes.data[0];
            wx.setStorageSync('userInfo', user);
            this.setData({ isLogin: true, userInfo: user });
            this.fetchUserGallery(openid);
          } else {
            // User does not exist, show registration modal
            this.setData({
              showRegisterModal: true,
              pendingOpenid: openid,
              registerTempNickname: '',
              hasUploadedAvatar: false,
            });
          }
        }).catch(() => {
           this.showError('登录失败：网络或数据库错误');
           this.setData({ isLoggingIn: false });
        });
      },
      fail: err => {
        this.showError('调用云函数失败，请检查配置');
        this.setData({ isLoggingIn: false });
        console.error(err);
      }
    });
  },

  onChooseAvatar(e) {
    const { avatarUrl } = e.detail;
    if (!avatarUrl) return;
    this.setData({
      registerTempAvatar: avatarUrl,
      hasUploadedAvatar: true
    });
  },

  onNicknameChange(e) {
    this.setData({ registerTempNickname: e.detail.value });
  },
  
  onNicknameInput(e) {
    this.setData({ registerTempNickname: e.detail.value });
  },

  onRegisterCancel() {
    this.setData({
      showRegisterModal: false,
      pendingOpenid: '',
    });
  },

  onOpenEditProfile() {
    if (!this.data.isLogin) return;
    this.setData({
      showEditModal: true,
      editTempAvatar: this.data.userInfo.avatar || this.data.registerTempAvatar,
      editTempNickname: this.data.userInfo.nickname || '',
      hasEditAvatarChanged: false,
    });
  },

  onChooseEditAvatar(e) {
    const { avatarUrl } = e.detail;
    if (!avatarUrl) return;
    this.setData({
      editTempAvatar: avatarUrl,
      hasEditAvatarChanged: true,
    });
  },

  onEditProfileCancel() {
    if (this.data.isUpdatingProfile) return;
    this.setData({ showEditModal: false });
  },

  onEditNicknameInput(e) {
    this.setData({ editTempNickname: e.detail.value });
  },

  onEditNicknameChange(e) {
    this.setData({ editTempNickname: e.detail.value });
  },

  async onEditProfileConfirm() {
    if (this.data.isUpdatingProfile) return;

    const nicknameChanged = this.data.editTempNickname.trim() !== (this.data.userInfo.nickname || '').trim();
    const avatarChanged = this.data.hasEditAvatarChanged && this.data.editTempAvatar;

    if (!nicknameChanged && !avatarChanged) {
      Toast({
        context: this,
        selector: '#t-toast',
        message: '请修改头像或昵称',
        theme: 'warning',
      });
      return;
    }

    if (nicknameChanged && !this.data.editTempNickname.trim()) {
      this.showError('昵称不能为空');
      return;
    }

    const userId = this.getCurrentUserId();
    if (!userId) {
      this.showError('无法识别用户ID，请重新登录');
      return;
    }

    this.setEditingProfile(true);

    try {
      let avatar = this.data.userInfo.avatar;

      // Upload new avatar if changed
      if (avatarChanged) {
        if (!wx.cloud || typeof wx.cloud.uploadFile !== 'function') {
          this.showError('当前环境不支持头像上传');
          return;
        }
        const cloudPath = `avatars/${userId}.jpg`;
        const uploadRes = await wx.cloud.uploadFile({
          cloudPath,
          filePath: this.data.editTempAvatar,
        });
        avatar = uploadRes.fileID;
      }

      const nickname = nicknameChanged ? this.data.editTempNickname.trim() : this.data.userInfo.nickname;

      const nextUserInfo = {
        ...this.data.userInfo,
        avatar,
        nickname,
      };
      wx.setStorageSync('userInfo', nextUserInfo);
      this.setData({
        userInfo: nextUserInfo,
        showEditModal: false,
        hasEditAvatarChanged: false,
      });
      this.syncPublishedWorksProfile(userId, {
        avatar,
        nickname,
      });

      const db = this.getDatabase();
      let dbSyncFailed = false;
      if (db) {
        try {
          if (nextUserInfo._id) {
            await db.collection('users').doc(nextUserInfo._id).update({
              data: {
                avatar,
                nickname,
                updatedAt: db.serverDate(),
              },
            });
          } else if (nextUserInfo._openid) {
            await db.collection('users').where({
              _openid: nextUserInfo._openid,
            }).update({
              data: {
                avatar,
                nickname,
                updatedAt: db.serverDate(),
              },
            });
          }
        } catch (err) {
          dbSyncFailed = true;
          console.error(err);
        }
      }

      Toast({
        context: this,
        selector: '#t-toast',
        message: dbSyncFailed ? '资料已更新，云端同步稍后完成' : '资料更新成功',
        theme: 'success',
      });
    } catch (err) {
      console.error(err);
      this.showError('资料更新失败，请稍后重试');
    } finally {
      this.setEditingProfile(false);
    }
  },

  async onRegisterConfirm() {
    if (this.data.isRegistering) return;

    const db = this.getDatabase();
    if (!db) {
      this.showError('云数据库未初始化');
      return;
    }

    const {
      registerTempNickname,
      registerTempAvatar,
      hasUploadedAvatar,
      pendingOpenid,
    } = this.data;
    
    if (!registerTempNickname.trim()) {
      this.showError('请输入昵称');
      return;
    }

    if (!pendingOpenid) {
      this.showError('登录信息已失效，请重新登录');
      return;
    }

    this.setRegistering(true);

    try {
      let finalAvatarUrl = registerTempAvatar;

      // Upload avatar to cloud storage if they chose one
      if (hasUploadedAvatar) {
        if (!wx.cloud || typeof wx.cloud.uploadFile !== 'function') {
          throw new Error('当前环境不支持头像上传');
        }
        const cloudPath = `avatars/${Date.now()}-${Math.floor(Math.random() * 1000)}.jpg`;
        const uploadRes = await wx.cloud.uploadFile({
          cloudPath,
          filePath: registerTempAvatar
        });
        finalAvatarUrl = uploadRes.fileID;
      }

      // Add user to database
      const newUser = {
        nickname: registerTempNickname,
        avatar: finalAvatarUrl,
        wechatId: `user_${Math.random().toString(36).slice(2, 8)}`,
        posts: 0,
        likes: 0,
        collections: 0,
        createdAt: db.serverDate()
      };

      const addRes = await db.collection('users').add({ data: newUser });
      
      // Merge with _id and store
      const { createdAt, ...persistedUser } = newUser;
      const finalUser = {
        ...persistedUser,
        _id: addRes._id,
        _openid: pendingOpenid,
      };
      
      wx.setStorageSync('userInfo', finalUser);
      this.setData({
        isLogin: true,
        userInfo: finalUser,
        showRegisterModal: false,
        pendingOpenid: '',
        registerTempNickname: '',
        hasUploadedAvatar: false,
      });
      this.fetchUserGallery(pendingOpenid);
      
      Toast({
        context: this,
        selector: '#t-toast',
        message: '注册成功',
        theme: 'success',
      });

    } catch (err) {
      console.error(err);
      this.showError('注册失败，请稍后重试');
    } finally {
      this.setRegistering(false);
    }
  },
  
  fetchUserGallery(userId, userInfo = this.data.userInfo || {}) {
    const db = this.getDatabase();
    const candidateIds = this.getUserIdCandidates(userId, userInfo);

    if (!db) {
      this.setData({ gallery: this.getLocalGallery(userInfo, userId) });
      return;
    }

    const queryList = [];
    const pushQuery = (condition) => {
      const key = JSON.stringify(condition);
      if (!queryList.find((item) => item.key === key)) {
        queryList.push({ key, condition });
      }
    };

    candidateIds.forEach((id) => {
      pushQuery({ ownerOpenid: id });
      pushQuery({ _openid: id });
      pushQuery({ ownerUserId: id });
      pushQuery({ ownerWechatId: id });
    });
    if (userInfo.nickname && userInfo.avatar) {
      pushQuery({ nickname: userInfo.nickname, avatar: userInfo.avatar });
    } else if (userInfo.nickname) {
      pushQuery({ nickname: userInfo.nickname });
    }

    const tasks = queryList.map((query) =>
      db.collection('images')
        .where(query.condition)
        .orderBy('createdAt', 'desc')
        .limit(20)
        .get()
        .catch((err) => {
          console.error('fetchUserGallery error:', err);
          return { data: [] };
        })
    );

    Promise.all(tasks).then((responses) => {
      const merged = [];
      const seen = new Set();
      responses.forEach((res) => {
        this.mapGalleryItems(res.data || []).forEach((item) => {
          const key = item._id || item.imageUrl;
          if (!key || seen.has(key)) return;
          seen.add(key);
          merged.push(item);
        });
      });
      if (merged.length > 0) {
        this.setData({ gallery: merged.slice(0, 20) });
      } else {
        this.setData({ gallery: this.getLocalGallery(userInfo, userId) });
      }
    });
  },

  showError(msg) {
    Toast({
      context: this,
      selector: '#t-toast',
      message: msg,
      theme: 'error',
      direction: 'column'
    });
  }
});
