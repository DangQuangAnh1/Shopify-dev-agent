// The agent never types or passes storefront passwords (CLAUDE.md hard rule). The storefront scripts keep their
// positional [password] slot for argument order only: it must be "" (empty).
// For a password-protected store use the "Share preview" link tokens (previewParams) instead.
module.exports = function noPassword(password) {
  if (password) {
    console.error('REFUSED: storefront password arguments are not allowed for the agent. Pass "" in the password slot ' +
      'and use previewParams from a Share preview link (_cd=…&_uid=…&preview_token=…) for password-protected stores.');
    process.exit(2);
  }
};
