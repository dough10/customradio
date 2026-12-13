const pug = require('pug');

const { t } = require('../../util/i18n.js');
const asyncHandler = require('../../util/asyncHandler.js');
const isAdmin = require('./../../util/isAdmin.js');

module.exports = asyncHandler(async (req, res) => {
  const user = req.user;

  res.send(pug.renderFile('./templates/index.pug', {
    user: user ? {
      id: user.id,
      email: user.email,
      picture: user.profilePictureUrl,
      firstName: user.firstName,
      lastName: user.lastName
    } : null,
    admin: isAdmin(req),
    lang: req.loadedLang,
    csrf: req.session.csrfToken,
    nonce: res.locals.nonce,
    title: t('title'),
    intro: t('intro'),
    hibyLink: t('hibyLink'),
    siteUse: t('siteUse'),
    step1: t('step1'),
    step2: t('step2'),
    filterLabel: t('filterLabel'),
    closeButtonText: t('closeButtonText'),
    downloadButtonText: t('downloadButtonText'),
    volume: t('volume'),
    thanks: t('thanks'),
    securityContact: t('securityContact'),
    clickDismiss: t('clickDismiss'),
    addStation: t('addStation'),
    addCase1: t('addCase1'),
    addCase2: t('addCase2'),
    stationURL: t('stationURL'),
    addButtonText: t('addButtonText'),
    stations: t('stations'),
    shareDownloadLink: t('shareDownloadLink'),
    linkshareInstructions: t('linkshareInstructions'),
    copyLinkText: t('copyLinkText'),
    shareOnSocialMedia: t('shareOnSocialMedia'),
    login: t('login'),
    logout: t('logout'),
    shareTXT: t('shareTXT'),
    signup: t('signup'),
    deleteAcc: t('deleteAcc')
  }));
});