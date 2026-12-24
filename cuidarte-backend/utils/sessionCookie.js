const development = process.env.APP_ENV === 'development';
module.exports = { cookieName: development ? 'cuidarte_dev_token' : 'token', cookieOptions: { httpOnly: true, secure: !development, sameSite: development ? 'lax' : 'none' } };
