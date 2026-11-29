import { apiV2 } from './apiClient';

export const minigameApi = {
  getState: () => apiV2.get('/me/minigame', { silent: true }),
  play: (cardIndex) => apiV2.post('/me/minigame/plays', { cardIndex }, { silent: true }),
};
