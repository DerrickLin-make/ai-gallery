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
    if (userInfo && (userInfo._openid || userInfo.wechatId)) {
      this.setData({ isLogin: true, userInfo });
      this.fetchUserGallery(userInfo._openid || userInfo.wechatId);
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

  syncPublishedWorksAvatar(ownerId, avatar) {
    const publishedWorks = wx.getStorageSync('publishedWorks') || [];
    if (!publishedWorks.length) return;

    let changed = false;
    const nextWorks = publishedWorks.map((item) => {
      if (item.ownerId !== ownerId || item.avatar === avatar) {
        return item;
      }
      changed = true;
      return { ...item, avatar };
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
      this.syncPublishedWorksAvatar(userId, avatar);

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
        message: dbSyncFailed ? '头像已更新，云端同步稍后完成' : '头像更新成功',
        theme: 'success',
      });
    } catch (err) {
      console.error(err);
      this.showError('头像更新失败，请稍后重试');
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
  
  fetchUserGallery(userId) {
    const publishedWorks = wx.getStorageSync('publishedWorks') || [];
    const ownWorks = publishedWorks
      .filter((item) => item.ownerId === userId)
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
      .map((item) => item.imageSrc);

    if (ownWorks.length > 0) {
      this.setData({ gallery: ownWorks });
      return;
    }

    const mockGallery = [
      'https://images.unsplash.com/photo-1620641788421-7a1c342ea42e',
      'https://images.unsplash.com/photo-1574169208507-84376144848b',
      'https://images.unsplash.com/photo-1543852786-1cf6624b9987',
      'https://images.unsplash.com/photo-1518791841217-8f162f1e1131'
    ];
    this.setData({ gallery: mockGallery });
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
