App({
  globalData: {
    serverUrl: 'http://127.0.0.1:3001',
    wsUrl: 'ws://127.0.0.1:3001/ws',
    version: '0.2.0',
  },
  onLaunch() {
    const savedServer = wx.getStorageSync('duck_town_server_url');
    if (savedServer && typeof savedServer === 'string') {
      this.globalData.serverUrl = savedServer;
      this.globalData.wsUrl = savedServer.replace(/^http/, 'ws').replace(/\/+$/, '') + '/ws';
    }
  },
});
