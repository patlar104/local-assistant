module.exports = {
  name: 'echo',
  async run(args) {
    return { echoed: args };
  },
};
