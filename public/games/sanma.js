// 3人麻雀（サンマ。サーバーとブラウザで共通）。くわしい決まりは mahjong.js
// 萬子の2〜8を抜いた108枚・持ち点35000点・チーなし・北抜き・ツモ損・ノーテン罰符は合計2000点。
import * as core from './mahjong.js';

export const id = 'sanma';
export const title = '3人麻雀';
export const sideNames = ['プレイヤー1', 'プレイヤー2', 'プレイヤー3'];
export const minPlayers = 3;
export const maxPlayers = 3;
export const init = (options, players, rng) => core.init(options, 3, rng);
export const { lobbyReturn, logTitle, OPTIONS, normalizeOptions, variantName, botDelay, canActOutOfTurn, viewFor, phaseText, scoreOf, tick, applyMove, aiMove } = core;
