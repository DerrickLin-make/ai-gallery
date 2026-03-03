
Component({
  data: {
    value: 'home',
    list: [
      { value: 'home', label: 'Ê×Ò³', icon: 'home' },
      { value: 'profile', label: 'ÎÒµÄ', icon: 'user' }
    ]
  },
  methods: {
    onChange(e) {
      const { value } = e.detail;
      this.setData({ value });
      wx.switchTab({ url: '/pages//' });
    },
    init() {
      const page = getCurrentPages().pop();
      const route = page ? page.route : '';
      const value = route.includes('profile') ? 'profile' : 'home';
      this.setData({ value });
    }
  }
});

