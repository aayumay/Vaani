// Minimal expo-router mock for Jest.
module.exports = {
  useRouter: () => ({ back: jest.fn(), push: jest.fn() }),
  Link: 'Link',
};
