module.exports = ({ user } = {}) => {
  if (!user) return false;
  return user.role === 'admin' || Boolean(user.roles?.includes('admin'));
};