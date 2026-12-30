const axios = require('axios');
const crypto = require('crypto');
const fs = require('fs');

class AmPremScraper {
  constructor(email) {
    if (!email || typeof email !== 'string' || !email.includes('@')) {
      throw new Error('Email tidak valid!');
    }
    this.email = email;
    this.idToken = null;
    this.refreshToken = null;
    this.uid = null;
  }

  static CFG = {
    key: 'AIzaSyDtG1AU22ErnQD60AzBAcaknySiz9_CEq0',
    idt: 'https://www.googleapis.com/identitytoolkit/v3/relyingparty',
    stk: 'https://securetoken.googleapis.com/v1/token',
    vfy: 'https://us-central1-alight-creative.cloudfunctions.net/verifyPurchase'
  };

  // Product ID list — rotate biar ga kena cache
  static PRODUCTS = [
    'am.full.sub.annual.19q4',
    'am.full.sub.annual',
    'am.premium.annual',
    'com.alightcreative.motion.premium.annual'
  ];

  static dip() {
    return [
      crypto.randomInt(1, 255),
      crypto.randomInt(0, 255),
      crypto.randomInt(0, 255),
      crypto.randomInt(1, 255)
    ].join('.');
  }

  static sp(h) {
    return {
      ...h,
      'x-forwarded-for': AmPremScraper.dip(),
      'x-real-ip': AmPremScraper.dip(),
      'client-ip': AmPremScraper.dip(),
      'x-client-ip': AmPremScraper.dip(),
      'x-originating-ip': AmPremScraper.dip(),
      'x-cluster-client-ip': AmPremScraper.dip()
    };
  }

  static get h1() {
    return {
      'content-type': 'application/json',
      'x-android-package': 'com.alightcreative.motion',
      'x-android-cert': 'ECA6BF91B8715A6F810ED0BBFC65B6CD578F52A8',
      'user-agent': 'dalvik/2.1.0 (linux; u; android 15; 23127pn0cc build/bp1a.250505.005)'
    };
  }

  static get h2() {
    return {
      'content-type': 'application/json; charset=utf-8',
      'user-agent': 'okhttp/3.12.1',
      'accept-encoding': 'gzip'
    };
  }

  static bad(e) {
    const d = e.response?.data;
    return d ? (typeof d === 'object' ? JSON.stringify(d) : String(d)) : e.message;
  }

  static extractCode(raw) {
    if (!raw) return null;
    let s = String(raw).replace(/&amp;/g, '&');
    try { s = decodeURIComponent(s); } catch {}

    try {
      const u = new URL(s);
      let c = u.searchParams.get('oobCode');
      if (!c) {
        const n = u.searchParams.get('link') || u.searchParams.get('q') || u.searchParams.get('url');
        if (n) {
          try { c = new URL(n).searchParams.get('oobCode'); } catch {}
        }
      }
      if (c) return c.replace(/[^a-zA-Z0-9_-]/g, '');
    } catch {}

    const m = s.match(/oobCode=([a-zA-Z0-9_-]+)/i);
    if (m) return m[1];

    const t = raw.trim();
    if (/^[a-zA-Z0-9_-]{10,}$/.test(t) && !t.includes('://')) return t;

    return null;
  }

  // Generate purchase token — format Google Play asli
  static genToken() {
    const az = 'abcdefghijklmnopqrstuvwxyz';
    const b64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
    const p1 = Array.from({ length: 22 }, () => az[crypto.randomInt(0, az.length)]).join('');
    const p2 = Array.from({ length: 128 }, () => b64[crypto.randomInt(0, b64.length)]).join('');
    return `${p1}.${p2}`;
  }

  // Generate FCM token
  static genFcm() {
    const an = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
    const p1 = Array.from({ length: 22 }, () => an[crypto.randomInt(0, an.length)]).join('');
    const p2 = crypto.randomInt(10, 99);
    const p3 = Array.from({ length: 140 }, () => an[crypto.randomInt(0, an.length)]).join('');
    return `${p1}${p2}:${p3}`;
  }

async sendMagicLink() {
  console.log(`📧 [SEND] Mengirim magic link ke: ${this.email}`);

  const c1 = {
    identifier: this.email,
    continueUri: 'http://localhost'
  };

  const c2 = {
    requestType: 6,
    email: this.email,
    androidInstallApp: true,
    canHandleCodeInApp: true,
    continueUrl: 'https://alightcreative.com?ui_sid=0366624874&ui_sd=0',
    iosBundleId: 'com.alightcreative.motion',
    androidPackageName: 'com.alightcreative.motion',
    androidMinimumVersion: '585',
    clientType: 'CLIENT_TYPE_ANDROID'
  };

  try {
    await axios.post(
      `${AmPremScraper.CFG.idt}/createAuthUri?key=${AmPremScraper.CFG.key}`,
      c1,
      { headers: AmPremScraper.sp(AmPremScraper.h1), timeout: 30000 }
    );

    const r = await axios.post(
      `${AmPremScraper.CFG.idt}/getOobConfirmationCode?key=${AmPremScraper.CFG.key}`,
      c2,
      { headers: AmPremScraper.sp(AmPremScraper.h1), timeout: 30000 }
    );

    return {
      success: true,
      message: 'Link berhasil dikirim',
      data: r.data
    };
  } catch (e) {
    throw new Error(`Send magic link gagal: ${AmPremScraper.bad(e)}`);
  }
}

async verifyMagicLink(rawLink) {
  console.log(`🔐 [VERIF] Memverifikasi email: ${this.email}`);

  const oobCode = AmPremScraper.extractCode(rawLink);

  if (!oobCode) {
    throw new Error('oobCode tidak ditemukan di magic link');
  }

  try {
    const a = await axios.post(
      `${AmPremScraper.CFG.idt}/emailLinkSignin?key=${AmPremScraper.CFG.key}`,
      {
        email: this.email,
        oobCode: oobCode,
        clientType: 'CLIENT_TYPE_ANDROID'
      },
      { headers: AmPremScraper.sp(AmPremScraper.h1), timeout: 30000 }
    );

    this.idToken = a.data.idToken;
    this.refreshToken = a.data.refreshToken;
    this.uid = a.data.localId;

    // Coba semua productId sampai dapat expiryTimeMillis > 0
    const premiumResult = await this.applyPremium();
    console.log('🔍 Response dari Alight Motion:', JSON.stringify(premiumResult, null, 2));

    let user = null;
    try {
      const b = await axios.post(
        `${AmPremScraper.CFG.idt}/getAccountInfo?key=${AmPremScraper.CFG.key}`,
        { idToken: this.idToken },
        { headers: AmPremScraper.sp(AmPremScraper.h1), timeout: 30000 }
      );
      user = b.data?.users?.[0] || null;
    } catch {}

    console.log(`✅ [VERIF] Sukses aktivasi premium untuk: ${this.email}`);

    return {
      success: true,
      message: 'Verifikasi berhasil! Premium aktif.',
      duration: '1 Year',
      orderId: premiumResult.order,
      data: {
        email: this.email,
        uid: this.uid,
        isNewUser: !!a.data.isNewUser,
        user: user,
        premium: premiumResult
      },
      idToken: this.idToken,
      refreshToken: this.refreshToken
    };
  } catch (e) {
    console.log(`❌ [VERIF] Gagal memverifikasi email: ${this.email}`);
    throw new Error(`Verifikasi gagal: ${AmPremScraper.bad(e)}`);
  }
}

  async refreshIdToken() {
    if (!this.refreshToken) {
      throw new Error('Refresh token tidak ada. Verifikasi dulu!');
    }

    try {
      const r = await axios.post(
        `${AmPremScraper.CFG.stk}?key=${AmPremScraper.CFG.key}`,
        {
          grant_type: 'refresh_token',
          refresh_token: this.refreshToken
        },
        { headers: AmPremScraper.sp(AmPremScraper.h1), timeout: 30000 }
      );

      this.idToken = r.data.id_token;
      this.refreshToken = r.data.refresh_token;

      return { success: true, idToken: this.idToken };
    } catch (e) {
      throw new Error(`Refresh token gagal: ${AmPremScraper.bad(e)}`);
    }
  }

  async applyPremium() {
    if (!this.idToken) {
      throw new Error('idToken tidak ada. Verifikasi dulu!');
    }

    const orderId = 'NexaPedia-' + Date.now() + '-' + crypto.randomBytes(4).toString('hex');

    // Coba tiap productId, pakai yang return expiryTimeMillis > 0
    let lastResult = null;
    for (const productId of AmPremScraper.PRODUCTS) {
      const token = 'mmgaobamlahbbeccfplmbkbb.AO-J1OzqG0or_GJJIx-ms8GrTm-jaglCRfhQSRPUZKpl2YspYS-oN7_94uv8RC5vQbvd_Ios2pPDStZ2n7F0hLE3FiOU7HS3R6Fquulv5xLXFECSv4ctElw';
      const body = {
        data: {
          productId,
          token,
          skuType: 'subs',
          orderId
        }
      };

      const headers = {
        ...AmPremScraper.h2,
        authorization: 'Bearer ' + this.idToken,
        'firebase-instance-id-token': 'cSDnCyp3T-uwp07z3tL86T:APA91bFkmvvsHw5nnqa1SBFci-99DRsKClLiETdRrVcJjS5yBx1v_FbCb1d8WhBuea_zmwnYBktyTIzcRhN4b6uNOUur9wPc0gKXmJDoZic0LhNq5V2s0xI'
      };

      try {
        const r = await axios.post(
          AmPremScraper.CFG.vfy,
          body,
          { headers: AmPremScraper.sp(headers), timeout: 30000 }
        );

        const result = r.data?.result || r.data;
        const expiry = result?.expiryTimeMillis || 0;

        console.log(`📦 [${productId}] expiry=${expiry} source=${result?.source}`);

        lastResult = {
          success: true,
          message: 'Premium berhasil diaktifkan!',
          order: orderId,
          productId,
          data: r.data
        };

        // Kalau expiryTimeMillis > 0, berarti beneran kena — stop
        if (expiry > 0) {
          console.log(`✅ Premium valid! expiry: ${new Date(expiry).toISOString()}`);
          break;
        }

      } catch (e) {
        console.log(`❌ [${productId}] error: ${AmPremScraper.bad(e)}`);
      }
    }

    if (!lastResult) {
      throw new Error('Apply premium gagal di semua productId');
    }

    return lastResult;
  }

  async activate(magicLink) {
    await this.sendMagicLink();
    return await this.verifyMagicLink(magicLink);
  }
}

module.exports = AmPremScraper;
