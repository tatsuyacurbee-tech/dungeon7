"use client";

import React, { useState, useEffect, useRef } from "react";

// ===== 型定義 =====
interface Player {
  name: string;
  floor: number;
  level: number;
  bossKills: number;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  luck: number;
  weapon: string;
  armor: string;
  accessory1: string;
  accessory2: string;
  enhanceCount: number;
}

interface Enemy {
  name: string;
  emoji: string;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  isBoss: boolean;
  isMetalSlime?: boolean;
  hitCount?: number;
  stunTurns?: number;
}

interface LootItem {
  name: string;
  stat: "atk" | "def" | "luck" | "special";
  val: number;
  emoji: string;
  slot: "weapon" | "armor" | "accessory1" | "accessory2";
  weight: number;
  special?: "lifesteal" | "stun";
}

interface RankingEntry {
  name: string;
  score: number;
  floor: number;
  level: number;
  bossKills: number;
}

// ===== 定数データ =====
const EARLY_ENEMIES = [
  { name: "スライム", emoji: "🟢", hp: 20, atk: 3, def: 0 },
  { name: "コウモリ", emoji: "🦇", hp: 15, atk: 4, def: 0 },
  { name: "ネズミ", emoji: "🐀", hp: 18, atk: 3, def: 0 },
];

const MID_ENEMIES = [
  { name: "ゴブリン", emoji: "👺", hp: 40, atk: 8, def: 2 },
  { name: "オオカミ", emoji: "🐺", hp: 50, atk: 10, def: 3 },
  { name: "スケルトン", emoji: "💀", hp: 45, atk: 9, def: 4 },
  { name: "オーク", emoji: "👹", hp: 60, atk: 12, def: 3 },
];

const LATE_ENEMIES = [
  { name: "ダークナイト", emoji: "🖤", hp: 80, atk: 18, def: 6 },
  { name: "ドラゴン", emoji: "🐉", hp: 100, atk: 22, def: 8 },
  { name: "デーモン", emoji: "👿", hp: 90, atk: 20, def: 7 },
  { name: "リッチ", emoji: "🧙", hp: 70, atk: 25, def: 5 },
  { name: "ゴーレム", emoji: "🗿", hp: 120, atk: 15, def: 12 },
];

const METAL_SLIME = { name: "メタルスライム", emoji: "🪙", hp: 3, atk: 1, def: 999, isMetalSlime: true };

const NORMAL_ACCESSORIES: LootItem[] = [
  { name: "回避の指輪", stat: "luck", val: 3, emoji: "💍", slot: "accessory1", weight: 60 },
  { name: "幸運の指輪", stat: "luck", val: 5, emoji: "💍", slot: "accessory1", weight: 20 },
];

const SPECIAL_ACCESSORIES: LootItem[] = [
  { name: "吸血の腕輪", stat: "special", val: 0, emoji: "🩸", slot: "accessory1", weight: 8, special: "lifesteal" },
  { name: "麻痺の魔石", stat: "special", val: 0, emoji: "⚡", slot: "accessory1", weight: 8, special: "stun" },
];

const LOOT_TABLE: LootItem[] = [
  { name: "鉄の剣", stat: "atk", val: 5, emoji: "⚔️", slot: "weapon", weight: 60 },
  { name: "鋼の剣", stat: "atk", val: 8, emoji: "⚔️", slot: "weapon", weight: 20 },
  { name: "鉄の鎧", stat: "def", val: 3, emoji: "🛡️", slot: "armor", weight: 60 },
  { name: "鋼の鎧", stat: "def", val: 5, emoji: "🛡️", slot: "armor", weight: 20 },
  ...NORMAL_ACCESSORIES,
];

const LOOT_TABLE_20F: LootItem[] = [
  ...LOOT_TABLE,
  ...SPECIAL_ACCESSORIES,
];

const EQUIP_SLOT_DEFS = [
  { slot: "weapon" as const, label: "⚔️ 武器", stat: "atk" as const, bonus: 2 },
  { slot: "armor" as const, label: "🛡️ 防具", stat: "def" as const, bonus: 2 },
  { slot: "accessory1" as const, label: "💍 装飾品1", stat: "luck" as const, bonus: 2 },
  { slot: "accessory2" as const, label: "💎 装飾品2", stat: "luck" as const, bonus: 2 },
];

const TOTAL_WEIGHT = LOOT_TABLE.reduce((s, i) => s + i.weight, 0);
const TOTAL_WEIGHT_20F = LOOT_TABLE_20F.reduce((s, i) => s + i.weight, 0);

function weightedDrop(floor: number = 1): LootItem {
  const table = floor >= 20 ? LOOT_TABLE_20F : LOOT_TABLE;
  const totalWeight = floor >= 20 ? TOTAL_WEIGHT_20F : TOTAL_WEIGHT;
  let r = Math.random() * totalWeight;
  for (const it of table) {
    r -= it.weight;
    if (r <= 0) return it;
  }
  return table[table.length - 1];
}

function hasSpecialAccessory(player: Player, special: "lifesteal" | "stun"): boolean {
  const acc1 = LOOT_TABLE_20F.find(i => player.accessory1.startsWith(i.name));
  const acc2 = LOOT_TABLE_20F.find(i => player.accessory2.startsWith(i.name));
  return (acc1?.special === special) || (acc2?.special === special);
}

// ===== 強化レベルを取得（+1, +2... をカウント）=====
function getEnhanceLevel(name: string): number {
  const match = name.match(/\+(\d+)$/);
  return match ? parseInt(match[1]) : 0;
}

// ===== ベース名を取得（+N を除いた名前）=====
function getBaseName(name: string): string {
  return name.replace(/\+\d+$/, "").trim();
}

// ===== ベースアイテムを検索 =====
function findBaseItem(name: string): LootItem | undefined {
  const baseName = getBaseName(name);
  return [...LOOT_TABLE, ...SPECIAL_ACCESSORIES].find((i) => i.name === baseName);
}

// ===== 装備のステータス値を計算（強化レベル込み）=====
// 巻物強化: 効果10%アップ（乗算）
function calcEquipStat(name: string, baseItem: LootItem): number {
  const level = getEnhanceLevel(name);
  return Math.round(baseItem.val * Math.pow(1.1, level));
}

// ===== HPに応じた主人公アイコン =====
function getPlayerEmoji(hp: number, maxHp: number): string {
  if (hp <= 0) return "👼"; // 死亡→天使
  const ratio = hp / maxHp;
  if (ratio > 0.6) return "😊"; // 元気
  if (ratio > 0.3) return "😟"; // 不安
  if (ratio > 0.1) return "😵"; // グロッキー
  return "🥵";                  // 瀕死
}

export default function LuckyDungeon() {
  // ===== 画面管理ステート =====
  const [screen, setScreen] = useState<"start" | "game" | "ranking" | "gameover">("start");

  // ===== ゲーム状態ステート =====
  const [inputName, setInputName] = useState("ぽけお");
  const [player, setPlayer] = useState<Player>({
    name: "冒険者", floor: 1, level: 1, bossKills: 0,
    hp: 100, maxHp: 100, atk: 10, def: 5, luck: 5,
    weapon: "なし", armor: "なし", accessory1: "なし", accessory2: "なし", enhanceCount: 0
  });
  const [enemy, setEnemy] = useState<Enemy | null>(null);
  const [eventDisplay, setEventDisplay] = useState<{ emoji: string; name: string } | null>(null);
  const [inBattle, setInBattle] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);
  const [showLevelUp, setShowLevelUp] = useState(false);
  const [finalScore, setFinalScore] = useState(0);
  const [myRankIndex, setMyRankIndex] = useState(-1);

  // ===== モーダル状態 =====
  // アクセサリー選択モーダル: どちらのスロットと交換するか選ぶ
  const [accSelectModal, setAccSelectModal] = useState<{
    active: boolean;
    item: LootItem | null;
    onDone?: (slot: "accessory1" | "accessory2" | null) => void;
  }>({ active: false, item: null });

  // 装備交換モーダル（アクセサリー以外 or スロット確定後）
  const [swapModal, setSwapModal] = useState<{
    active: boolean;
    item: LootItem | null;
    onDone?: (yes: boolean) => void;
    isMerge?: boolean; // 合成モード
  }>({ active: false, item: null });

  const [scrollModal, setScrollModal] = useState<{ active: boolean; phase: 1 | 2 | 3; resultText: string }>({ active: false, phase: 1, resultText: "" });

  const playerRef = useRef(player);
  const enemyRef = useRef(enemy);
  const inBattleRef = useRef(inBattle);
  const logBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => { playerRef.current = player; }, [player]);
  useEffect(() => { enemyRef.current = enemy; }, [enemy]);
  useEffect(() => { inBattleRef.current = inBattle; }, [inBattle]);

  useEffect(() => {
    if (logBoxRef.current) {
      logBoxRef.current.scrollTop = logBoxRef.current.scrollHeight;
    }
  }, [logs]);

  const addLog = (t: string) => {
    setLogs((prev) => {
      const next = [...prev, t];
      if (next.length > 50) next.shift();
      return next;
    });
  };

  // ===== ランキング処理 =====
  const getRanking = (): RankingEntry[] => {
    try {
      return JSON.parse(localStorage.getItem("dungeonRanking") || "[]");
    } catch {
      return [];
    }
  };

  const handleAddRanking = (p: Player, score: number) => {
    const list = getRanking();
    const entry = { name: p.name, score, floor: p.floor, level: p.level, bossKills: p.bossKills };
    list.push(entry);
    list.sort((a, b) => b.score - a.score);
    if (list.length > 20) list.length = 20;
    localStorage.setItem("dungeonRanking", JSON.stringify(list));
    const idx = list.findIndex(r => r.name === entry.name && r.score === entry.score && r.floor === entry.floor);
    setMyRankIndex(idx);
  };

  // ===== ゲーム開始 =====
  const startGame = () => {
    const freshPlayer: Player = {
      name: inputName.trim() || "冒険者",
      floor: 1, level: 1, bossKills: 0,
      hp: 100, maxHp: 100, atk: 10, def: 5, luck: 5,
      weapon: "なし", armor: "なし", accessory1: "なし", accessory2: "なし", enhanceCount: 0
    };
    setPlayer(freshPlayer);
    setEnemy(null);
    setEventDisplay(null);
    setInBattle(false);
    setShowLevelUp(false);
    setLogs(["冒険開始！"]);
    setScreen("game");
  };

  // ===== ターン制バトル =====
  const executeBattleTurn = () => {
    if (!enemyRef.current || playerRef.current.hp <= 0) return;

    const currentEnemy = enemyRef.current;
    const isMetalSlime = currentEnemy.isMetalSlime === true;

    if (isMetalSlime && Math.random() < 0.4) {
      addLog(`${currentEnemy.name}は逃げてしまった！`);
      setEnemy(null);
      setEventDisplay(null);
      setInBattle(false);
      setPlayer((prev) => ({ ...prev, floor: prev.floor + 1 }));
      return;
    }

    let pDmg: number;
    const isCrit = Math.random() < playerRef.current.luck / 200;

    if (isMetalSlime) {
      pDmg = isCrit ? 3 : 1;
    } else {
      pDmg = Math.max(1, playerRef.current.atk - currentEnemy.def);
      if (isCrit) pDmg *= 2;
    }

    if (isCrit) {
      addLog(`クリティカル！ ${pDmg}ダメージ`);
      if (hasSpecialAccessory(playerRef.current, "stun") && !currentEnemy.stunTurns && Math.random() < 0.3) {
        setEnemy((prev) => prev ? { ...prev, stunTurns: 3 } : null);
        if (enemyRef.current) enemyRef.current.stunTurns = 3;
        addLog(`⚡ 麻痺！敵が3ターン動けない！`);
      }
    } else {
      addLog(`${pDmg}ダメージ`);
    }

    if (hasSpecialAccessory(playerRef.current, "lifesteal") && !isMetalSlime) {
      const healAmount = Math.max(1, Math.floor(pDmg * 0.1));
      setPlayer((prev) => ({ ...prev, hp: Math.min(prev.maxHp, prev.hp + healAmount) }));
      addLog(`🩸 吸血で ${healAmount} 回復`);
    }

    const nextEnemyHp = Math.max(0, currentEnemy.hp - pDmg);

    if (nextEnemyHp <= 0) {
      const isBoss = currentEnemy.isBoss;
      setEnemy((prev) => prev ? { ...prev, hp: 0 } : null);

      if (isMetalSlime) {
        addLog(`${currentEnemy.name} 撃破！大量の経験値を獲得！`);
      } else {
        addLog(`${currentEnemy.name} 撃破！`);
      }

      setPlayer((prev) => {
        const nextFloor = prev.floor + 1;
        const nextBossKills = isBoss ? prev.bossKills + 1 : prev.bossKills;
        let nextLevel = prev.level;
        let triggeredLevelUp = false;

        const levelGain = isMetalSlime ? 4 : (nextFloor % 5 === 0 ? 1 : 0);
        if (levelGain > 0) {
          nextLevel += levelGain;
          triggeredLevelUp = true;
        }

        setTimeout(() => {
          if (triggeredLevelUp) {
            addLog(isMetalSlime ? `${levelGain}レベルアップ！HPが全回復した！` : "レベルアップ！HPが全回復した！");
            setShowLevelUp(true);
          }
          if (!isMetalSlime) {
            handlePostBattleLoot(isBoss, triggeredLevelUp, prev.floor);
          } else {
            setEventDisplay(null);
          }
        }, 500);

        const nextHp = triggeredLevelUp ? prev.maxHp : prev.hp;
        return { ...prev, floor: nextFloor, bossKills: nextBossKills, level: nextLevel, hp: nextHp };
      });

      setInBattle(false);
      return;
    }

    setEnemy((prev) => prev ? { ...prev, hp: nextEnemyHp } : null);
    enemyRef.current.hp = nextEnemyHp;

    setTimeout(() => {
      if (playerRef.current.hp <= 0) return;

      if (enemyRef.current?.stunTurns && enemyRef.current.stunTurns > 0) {
        const remaining = enemyRef.current.stunTurns - 1;
        setEnemy((prev) => prev ? { ...prev, stunTurns: remaining } : null);
        if (enemyRef.current) enemyRef.current.stunTurns = remaining;
        addLog(`⚡ 敵は麻痺で動けない！（残り${remaining}ターン）`);
        setTimeout(executeBattleTurn, 300);
        return;
      }

      const evasionRate = isMetalSlime ? 0.7 : playerRef.current.luck / 300;
      const isEvade = Math.random() < evasionRate;

      if (isEvade) {
        addLog("回避！");
      } else {
        const eDmg = Math.max(1, enemyRef.current!.atk - playerRef.current.def);
        const nextPlayerHp = Math.max(0, playerRef.current.hp - eDmg);
        setPlayer((prev) => ({ ...prev, hp: nextPlayerHp }));
        addLog(`${eDmg}ダメージ受けた`);

        if (nextPlayerHp <= 0) {
          addLog("GAME OVER");
          const score = playerRef.current.floor * 100 + playerRef.current.level * 50 + playerRef.current.bossKills * 500 + (playerRef.current.atk + playerRef.current.def + playerRef.current.luck) * 10 + playerRef.current.enhanceCount * 300;
          setFinalScore(score);
          setTimeout(() => {
            handleAddRanking(playerRef.current, score);
            setScreen("gameover");
          }, 1000);
          return;
        }
      }

      setTimeout(executeBattleTurn, 300);
    }, 300);
  };

  const startBattle = (nextEnemy: Enemy) => {
    setInBattle(true);
    setEnemy(nextEnemy);
    enemyRef.current = nextEnemy;
    setEventDisplay({ emoji: nextEnemy.emoji, name: nextEnemy.name });
    addLog(`⚔️ ${nextEnemy.name} 出現！`);
    setTimeout(executeBattleTurn, 400);
  };

  // ===== アイテム取得の共通処理 =====
  // 同名装備（合成可能かどうか）判定
  function isSameBaseEquip(currentName: string, newItem: LootItem): boolean {
    if (currentName === "なし") return false;
    return getBaseName(currentName) === newItem.name;
  }

  // 合成処理: 同じ装備を合成して+1強化
  const applyMerge = (
    prev: Player,
    slot: "weapon" | "armor" | "accessory1" | "accessory2",
    item: LootItem
  ): Player => {
    const currentName = prev[slot];
    const currentLevel = getEnhanceLevel(currentName);
    const newLevel = currentLevel + 1;
    const newName = getBaseName(currentName) + `+${newLevel}`;

    const base = findBaseItem(currentName);
    if (!base || base.stat === "special") {
      // 特殊効果装備は合成不可（念のため）
      return prev;
    }

    const slotDef = EQUIP_SLOT_DEFS.find(e => e.slot === slot)!;
    const oldStat = calcEquipStat(currentName, base);
    const newStat = calcEquipStat(newName, base);
    const statDiff = newStat - oldStat;

    return {
      ...prev,
      [slot]: newName,
      [slotDef.stat]: prev[slotDef.stat] + statDiff,
      enhanceCount: prev.enhanceCount + 1,
    };
  };

  // ===== アイテムドロップの解決（空きスロット/合成/交換 を判定）=====
  const resolveItemDrop = (
    item: LootItem,
    hasLeveledUp: boolean,
    isFromExplore: boolean = false
  ) => {
    const p = playerRef.current;
    const isAccessory = item.slot === "accessory1" || item.slot === "accessory2";

    // --- アクセサリーの場合 ---
    if (isAccessory) {
      const slot1Empty = p.accessory1 === "なし";
      const slot2Empty = p.accessory2 === "なし";

      // 両方空き → accessory1に自動装備
      if (slot1Empty && slot2Empty) {
        autoEquip(item, "accessory1", hasLeveledUp);
        return;
      }

      // 片方空き → その空きスロットに自動装備
      if (slot1Empty) {
        autoEquip(item, "accessory1", hasLeveledUp);
        return;
      }
      if (slot2Empty) {
        autoEquip(item, "accessory2", hasLeveledUp);
        return;
      }

      // 両方埋まり → 合成チェック or スロット選択モーダル
      const canMerge1 = isSameBaseEquip(p.accessory1, item) && findBaseItem(p.accessory1)?.stat !== "special";
      const canMerge2 = isSameBaseEquip(p.accessory2, item) && findBaseItem(p.accessory2)?.stat !== "special";

      // スロット選択モーダルを出す（合成可能かどうか含めて表示）
      setAccSelectModal({
        active: true,
        item,
        onDone: (chosenSlot) => {
          setAccSelectModal({ active: false, item: null });
          if (!chosenSlot) {
            addLog(`${item.emoji} ${item.name} は捨てた`);
            if (!hasLeveledUp) setEventDisplay(null);
            return;
          }

          const currentName = chosenSlot === "accessory1" ? playerRef.current.accessory1 : playerRef.current.accessory2;
          const canMergeChosen = isSameBaseEquip(currentName, item) && findBaseItem(currentName)?.stat !== "special";

          if (canMergeChosen) {
            // 合成
            setPlayer((prev) => applyMerge(prev, chosenSlot, item));
            const newLevel = getEnhanceLevel(currentName) + 1;
            addLog(`✨ ${getBaseName(currentName)} を合成！ +${newLevel} に強化！`);
            if (!hasLeveledUp) setEventDisplay(null);
          } else {
            // 交換モーダルへ（スロット確定済み）
            const fixedItem = { ...item, slot: chosenSlot };
            openSwapModal(fixedItem, hasLeveledUp);
          }
        },
      });
      return;
    }

    // --- 武器・防具の場合 ---
    const currentName = p[item.slot];
    if (currentName === "なし") {
      autoEquip(item, item.slot, hasLeveledUp);
      return;
    }

    // 同じ名前（ベース）→ 合成
    const canMerge = isSameBaseEquip(currentName, item) && findBaseItem(currentName)?.stat !== "special";
    if (canMerge) {
      setSwapModal({
        active: true,
        item,
        isMerge: true,
        onDone: (yes) => {
          if (yes) {
            setPlayer((prev) => applyMerge(prev, item.slot, item));
            const newLevel = getEnhanceLevel(currentName) + 1;
            addLog(`✨ ${getBaseName(currentName)} を合成！ +${newLevel} に強化！`);
          } else {
            addLog(`${item.emoji} ${item.name} は捨てた`);
          }
          setSwapModal({ active: false, item: null });
          if (!hasLeveledUp) setEventDisplay(null);
        },
      });
      return;
    }

    // 別の装備 → 交換モーダル
    openSwapModal(item, hasLeveledUp);
  };

  // 空きスロットへ自動装備
  const autoEquip = (
    item: LootItem,
    slot: "weapon" | "armor" | "accessory1" | "accessory2",
    hasLeveledUp: boolean
  ) => {
    setPlayer((prev) => {
      const newState: Player = { ...prev, [slot]: item.name };
      if (item.stat !== "special") {
        newState[item.stat] = prev[item.stat] + item.val;
      }
      return newState;
    });
    const specialDesc = item.special === "lifesteal" ? "（攻撃時HP10%回復）" :
      item.special === "stun" ? "（クリティカル時30%で3ターンスタン）" : "";
    addLog(`${item.emoji} ${item.name} を装備！${specialDesc}`);
    if (!hasLeveledUp) setEventDisplay(null);
  };

  // 交換モーダルを開く（スロット確定済みのitem を渡す）
  const openSwapModal = (item: LootItem, hasLeveledUp: boolean) => {
    setSwapModal({
      active: true,
      item,
      isMerge: false,
      onDone: (yes) => {
        if (yes) {
          setPlayer((prev) => {
            const currentName = prev[item.slot];
            const curBase = findBaseItem(currentName);
            const curStatVal = curBase && curBase.stat !== "special" ? calcEquipStat(currentName, curBase) : 0;
            const slotDef = EQUIP_SLOT_DEFS.find(e => e.slot === item.slot)!;

            const newState: Player = { ...prev, [item.slot]: item.name };
            if (curBase && curBase.stat !== "special") {
              newState[slotDef.stat] = prev[slotDef.stat] - curStatVal;
            }
            if (item.stat !== "special") {
              newState[item.stat] = newState[item.stat] + item.val;
            }
            return newState;
          });
          const specialDesc = item.special === "lifesteal" ? "（攻撃時HP10%回復）" :
            item.special === "stun" ? "（クリティカル時30%で3ターンスタン）" : "";
          addLog(`${item.emoji} ${item.name} に交換！${specialDesc}`);
        } else {
          addLog(`${item.emoji} ${item.name} は拾わなかった`);
        }
        setSwapModal({ active: false, item: null });
        if (!hasLeveledUp) setEventDisplay(null);
      },
    });
  };

  // ===== 戦闘後ドロップ =====
  const handlePostBattleLoot = (isBoss: boolean, hasLeveledUp: boolean, currentFloor: number) => {
    const baseDropRate = isBoss ? 0.50 : 0.15;
    if (Math.random() > baseDropRate) {
      if (!hasLeveledUp) setEventDisplay(null);
      return;
    }

    const hasEquip = EQUIP_SLOT_DEFS.some(e => playerRef.current[e.slot] !== "なし");
    const canDropScroll = currentFloor >= 30 && hasEquip;
    const scrollChance = canDropScroll ? (isBoss ? 0.25 : 0.15) : 0;
    const isScrollDrop = Math.random() < scrollChance;

    if (isScrollDrop) {
      setEventDisplay({ emoji: "📜", name: "装備強化巻物を発見！" });
      addLog("📜 装備強化巻物を発見！");
      setTimeout(() => {
        setEventDisplay(null);
        setScrollModal({ active: true, phase: 1, resultText: "" });
      }, 1000);
    } else {
      const item = weightedDrop(currentFloor);
      addLog(`${item.emoji} ${item.name} を発見！`);
      resolveItemDrop(item, hasLeveledUp);
    }
  };

  // ===== 探索メイン =====
  const handleExplore = () => {
    if (inBattle || showLevelUp || swapModal.active || scrollModal.active || accSelectModal.active) return;

    setEventDisplay(null);
    setEnemy(null);

    const f = player.floor;

    if (f % 10 === 0) {
      let bossHp: number, bossAtk: number, bossDef: number;
      if (f <= 10) {
        bossHp = 50; bossAtk = 6; bossDef = 1;
      } else if (f <= 30) {
        bossHp = 80 + (f - 10) * 4;
        bossAtk = 10 + Math.floor((f - 10) * 0.6);
        bossDef = 3 + Math.floor((f - 10) * 0.15);
      } else {
        bossHp = 160 + (f - 30) * 5;
        bossAtk = 22 + Math.floor((f - 30) * 0.8);
        bossDef = 6 + Math.floor((f - 30) * 0.2);
      }
      const bossEnemy: Enemy = {
        name: f <= 10 ? "見習いボス" : f <= 30 ? "ダンジョンボス" : "魔王",
        emoji: f <= 10 ? "👻" : f <= 30 ? "💀" : "😈",
        hp: bossHp, maxHp: bossHp, atk: bossAtk, def: bossDef, isBoss: true
      };
      startBattle(bossEnemy);
      return;
    }

    const roll = Math.random();

    if (f >= 31 && roll < 0.03) {
      const metalEnemy: Enemy = {
        name: METAL_SLIME.name, emoji: METAL_SLIME.emoji,
        hp: METAL_SLIME.hp, maxHp: METAL_SLIME.hp,
        atk: METAL_SLIME.atk, def: METAL_SLIME.def,
        isBoss: false, isMetalSlime: true, hitCount: 0
      };
      addLog("✨ なんとメタルスライムが現れた！");
      startBattle(metalEnemy);
      return;
    }

    if (roll < 0.70) {
      let enemyPool: typeof EARLY_ENEMIES;
      let scalingFactor: number;
      if (f <= 10) { enemyPool = EARLY_ENEMIES; scalingFactor = 0; }
      else if (f <= 30) { enemyPool = MID_ENEMIES; scalingFactor = (f - 10) * 0.5; }
      else { enemyPool = LATE_ENEMIES; scalingFactor = (f - 30) * 1.2; }

      const base = enemyPool[Math.floor(Math.random() * enemyPool.length)];
      const regularEnemy: Enemy = {
        name: base.name, emoji: base.emoji,
        hp: Math.floor(base.hp + scalingFactor * 3),
        maxHp: Math.floor(base.hp + scalingFactor * 3),
        atk: Math.floor(base.atk + scalingFactor),
        def: Math.floor(base.def + scalingFactor * 0.3),
        isBoss: false
      };
      startBattle(regularEnemy);
    } else if (roll < 0.75) {
      // 宝箱イベント
      const item = weightedDrop(f);
      setEventDisplay({ emoji: "📦", name: "宝箱（レア！）" });
      addLog(`📦 宝箱から ${item.name} が出た！`);
      setTimeout(() => {
        setPlayer(prev => ({ ...prev, floor: prev.floor + 1 }));
        resolveItemDrop(item, false, true);
      }, 800);
    } else if (roll < 0.82) {
      setEventDisplay({ emoji: "🛏️", name: "休息所を発見！" });
      const healAmount = Math.floor(player.maxHp * 0.30);
      const newHp = Math.min(player.maxHp, player.hp + healAmount);
      setPlayer((prev) => ({ ...prev, floor: prev.floor + 1, hp: newHp }));
      addLog(`🛏️ 休息所を発見！ HP30%回復（+${healAmount}）`);
    } else if (roll < 0.92) {
      const trapDamage = Math.floor(player.maxHp * 0.1);
      setEventDisplay({ emoji: "⚠️", name: "罠だ！" });
      setPlayer((prev) => ({ ...prev, floor: prev.floor + 1, hp: Math.max(1, prev.hp - trapDamage) }));
      addLog(`⚠️ 罠を踏んだ！ ${trapDamage}ダメージ`);
    } else {
      addLog("👣 何もなかった…");
      setPlayer((prev) => ({ ...prev, floor: prev.floor + 1 }));
    }
  };

  // ===== レベルアップ =====
  const handleLevelUpStat = (statType: "hp" | "atk" | "def" | "luck") => {
    setPlayer((prev) => {
      const next = { ...prev };
      if (statType === "hp") { next.maxHp += 20; next.hp += 20; addLog("❤️ HP+20"); }
      if (statType === "atk") { next.atk += 3; addLog("⚔️ 攻撃+3"); }
      if (statType === "def") { next.def += 2; addLog("🛡️ 防御+2"); }
      if (statType === "luck") { next.luck += 2; addLog("🍀 運+2"); }
      return next;
    });
    setShowLevelUp(false);
  };

  // ===== 巻物強化（成功時: 効果10%アップ）=====
  const handleApplyScroll = (slotDef: typeof EQUIP_SLOT_DEFS[number]) => {
    const success = Math.random() < 0.6;
    const oldName = player[slotDef.slot];
    const base = findBaseItem(oldName);

    if (success) {
      // 10%アップの強化: 現在のステータスを10%増やす
      const currentStatVal = base && base.stat !== "special" ? calcEquipStat(oldName, base) : 0;
      const bonus = Math.max(1, Math.round(currentStatVal * 0.1));
      const currentLevel = getEnhanceLevel(oldName);
      const newLevel = currentLevel + 1;
      const newName = getBaseName(oldName) + `+${newLevel}`;

      // ステータスを直接加算（乗算ではなくbonusを足す形で反映）
      setPlayer((prev) => ({
        ...prev,
        [slotDef.slot]: newName,
        [slotDef.stat]: prev[slotDef.stat] + bonus,
        enhanceCount: prev.enhanceCount + 1,
      }));
      const statLabel = slotDef.stat === "atk" ? "攻撃" : slotDef.stat === "def" ? "防御" : "運";
      setScrollModal(prev => ({
        ...prev,
        phase: 3,
        resultText: `✨ 成功！\n${oldName} → ${newName}\n${statLabel} +${bonus}（10%アップ）`
      }));
      addLog(`✨ 巻物成功！ ${newName} に強化！（${statLabel}+${bonus}）`);
    } else {
      const curStatVal = base && base.stat !== "special" ? calcEquipStat(oldName, base) : 0;
      setPlayer((prev) => ({
        ...prev,
        [slotDef.slot]: "なし",
        [slotDef.stat]: prev[slotDef.stat] - curStatVal,
      }));
      setScrollModal(prev => ({
        ...prev,
        phase: 3,
        resultText: `💥 失敗… ${oldName} が壊れた！`
      }));
      addLog(`💥 巻物失敗… ${oldName} が破壊された`);
    }
  };

  // ===== 装備比較ヘルパー =====
  const getEquipComparison = (item: LootItem) => {
    const slotDef = EQUIP_SLOT_DEFS.find(e => e.slot === item.slot)!;
    const currentName = player[item.slot];
    const curBase = findBaseItem(currentName);
    const curStatVal = curBase && curBase.stat !== "special" ? calcEquipStat(currentName, curBase) : 0;
    const newStatVal = item.stat !== "special" ? item.val : 0;
    const diff = newStatVal - curStatVal;
    const statLabel = slotDef.stat === "atk" ? "攻撃" : slotDef.stat === "def" ? "防御" : "運";
    const curSpecial = curBase?.special;
    const newSpecial = item.special;
    const curSpecialDesc = curSpecial === "lifesteal" ? "攻撃時HP10%回復" : curSpecial === "stun" ? "クリティカル時スタン" : "";
    const newSpecialDesc = newSpecial === "lifesteal" ? "攻撃時HP10%回復" : newSpecial === "stun" ? "クリティカル時スタン" : "";
    return { currentName, curStatVal, newStatVal, diff, statLabel, slotDef, curSpecialDesc, newSpecialDesc, isSpecial: item.stat === "special" };
  };

  // ===== 合成時の比較ヘルパー =====
  const getMergeComparison = (item: LootItem) => {
    const slotDef = EQUIP_SLOT_DEFS.find(e => e.slot === item.slot)!;
    const currentName = player[item.slot];
    const base = findBaseItem(currentName);
    if (!base) return null;
    const currentStat = calcEquipStat(currentName, base);
    const currentLevel = getEnhanceLevel(currentName);
    const newLevel = currentLevel + 1;
    const newName = getBaseName(currentName) + `+${newLevel}`;
    const newStat = calcEquipStat(newName, base);
    const statLabel = slotDef.stat === "atk" ? "攻撃" : slotDef.stat === "def" ? "防御" : "運";
    return { currentName, newName, currentStat, newStat, statLabel, gain: newStat - currentStat };
  };

  const renderSwapModalContent = () => {
    if (!swapModal.item) return null;
    const item = swapModal.item;

    // 合成モード
    if (swapModal.isMerge) {
      const mc = getMergeComparison(item);
      if (!mc) return null;
      return (
        <div className="space-y-4">
          <div className="text-center py-3 px-4 rounded-xl border-2 bg-yellow-950/50 border-yellow-500/60 text-yellow-300">
            <div className="text-2xl font-bold mb-1">⚗️ 合成できる！</div>
            <div className="text-sm">{mc.statLabel} が +{mc.gain} 上がる</div>
          </div>
          <div className="flex justify-center items-center gap-2">
            <div className="bg-zinc-800 rounded-lg p-3 min-w-[110px] text-sm border border-zinc-700 text-center">
              <div className="text-xs text-zinc-500 mb-1">今の装備</div>
              <div className="font-bold text-white">{mc.currentName}</div>
              <div className="text-sky-400 font-mono">{mc.statLabel} +{mc.currentStat}</div>
            </div>
            <div className="text-3xl font-bold text-yellow-400">⚗️</div>
            <div className="bg-yellow-950/30 rounded-lg p-3 min-w-[110px] text-sm border-2 border-yellow-600/50 text-center">
              <div className="text-xs text-zinc-500 mb-1">合成後</div>
              <div className="font-bold text-white">{mc.newName}</div>
              <div className="text-yellow-400 font-mono">{mc.statLabel} +{mc.newStat}</div>
            </div>
          </div>
        </div>
      );
    }

    // 通常交換モード
    const { currentName, curStatVal, newStatVal, diff, statLabel, curSpecialDesc, newSpecialDesc, isSpecial } = getEquipComparison(item);
    const isStronger = isSpecial ? !!newSpecialDesc : diff > 0;
    const isWeaker = isSpecial ? !newSpecialDesc && !!curSpecialDesc : diff < 0;

    return (
      <div className="space-y-4">
        <div className={`text-center py-3 px-4 rounded-xl border-2 ${isSpecial ? "bg-purple-950/50 border-purple-500/60 text-purple-400" : isStronger ? "bg-green-950/50 border-green-500/60 text-green-400" : isWeaker ? "bg-red-950/50 border-red-500/60 text-red-400" : "bg-zinc-800/50 border-zinc-600/60 text-zinc-300"}`}>
          <div className="text-2xl font-bold mb-1">
            {isSpecial ? "✨ 特殊効果！" : isStronger ? "強い！" : isWeaker ? "弱い" : "同じ"}
          </div>
          <div className="text-sm opacity-90">
            {isSpecial ? newSpecialDesc : isStronger ? `${statLabel}が +${diff} 上がる` : isWeaker ? `${statLabel}が ${diff} 下がる` : "性能は変わらない"}
          </div>
        </div>
        <div className="flex justify-center items-center gap-2 flex-wrap">
          <div className="bg-zinc-800 rounded-lg p-3 min-w-[110px] text-sm border border-zinc-700 text-center">
            <div className="text-xs text-zinc-500 mb-1">今の装備</div>
            <div className="font-bold text-white">{currentName}</div>
            {curSpecialDesc ? <div className="text-purple-400 text-xs">{curSpecialDesc}</div> : <div className="text-sky-400 font-mono">{statLabel} +{curStatVal}</div>}
          </div>
          <div className={`text-3xl font-bold ${isSpecial ? "text-purple-400" : isStronger ? "text-green-400" : isWeaker ? "text-red-400" : "text-zinc-500"}`}>→</div>
          <div className={`rounded-lg p-3 min-w-[110px] text-sm border-2 text-center ${isSpecial ? "bg-purple-950/30 border-purple-600/50" : isStronger ? "bg-green-950/30 border-green-600/50" : isWeaker ? "bg-red-950/30 border-red-600/50" : "bg-zinc-800 border-zinc-600"}`}>
            <div className="text-xs text-zinc-500 mb-1">新しい装備</div>
            <div className="font-bold text-white">{item.name}</div>
            {newSpecialDesc ? <div className="text-purple-400 text-xs">{newSpecialDesc}</div> : <div className={`font-mono ${isStronger ? "text-green-400" : isWeaker ? "text-red-400" : "text-sky-400"}`}>{statLabel} +{newStatVal}</div>}
          </div>
        </div>
      </div>
    );
  };

  // ===== シェア機能 =====
  const handleShare = async () => {
    const shareUrl = window.location.href;
    if (navigator.share) {
      try { await navigator.share({ title: "運ゲーダンジョン", text: "🎲 運ゲーダンジョンで遊ぼう！", url: shareUrl }); } catch { }
    } else {
      try { await navigator.clipboard.writeText(shareUrl); alert("URLをコピーしました！友達に送ってね！"); }
      catch { alert(`このURLを友達に送ってね: ${shareUrl}`); }
    }
  };

  // ===== アクセサリースロット選択モーダルの比較表示 =====
  const renderAccSlotOption = (slot: "accessory1" | "accessory2", item: LootItem) => {
    const currentName = player[slot];
    const curBase = findBaseItem(currentName);
    const slotLabel = slot === "accessory1" ? "💍 装飾品1" : "💎 装飾品2";

    const canMerge = isSameBaseEquip(currentName, item) && curBase?.stat !== "special";
    const curSpecialDesc = curBase?.special === "lifesteal" ? "吸血" : curBase?.special === "stun" ? "麻痺" : "";
    const curStatVal = curBase && curBase.stat !== "special" ? calcEquipStat(currentName, curBase) : 0;
    const newStatVal = item.stat !== "special" ? item.val : 0;
    const diff = newStatVal - curStatVal;

    let badge = "";
    let badgeColor = "text-zinc-400";
    if (canMerge) { badge = "⚗️ 合成"; badgeColor = "text-yellow-400"; }
    else if (item.stat === "special") { badge = "✨ 特殊交換"; badgeColor = "text-purple-400"; }
    else if (diff > 0) { badge = `↑ +${diff}`; badgeColor = "text-green-400"; }
    else if (diff < 0) { badge = `↓ ${diff}`; badgeColor = "text-red-400"; }
    else { badge = "同じ"; badgeColor = "text-zinc-400"; }

    return (
      <button
        key={slot}
        onClick={() => accSelectModal.onDone?.(slot)}
        className="w-full bg-zinc-950 border border-zinc-700 hover:border-sky-500 rounded-xl p-3 text-left transition group"
      >
        <div className="flex justify-between items-center">
          <div>
            <div className="text-xs text-zinc-500 mb-0.5">{slotLabel}</div>
            <div className="font-bold text-white text-sm">{currentName}</div>
            {curSpecialDesc
              ? <div className="text-purple-400 text-xs">{curSpecialDesc}</div>
              : curBase && curBase.stat !== "special"
                ? <div className="text-sky-400 text-xs font-mono">現在 +{curStatVal}</div>
                : null
            }
          </div>
          <div className={`font-bold text-base ${badgeColor}`}>{badge}</div>
        </div>
      </button>
    );
  };

  return (
    <div className="bg-zinc-950 text-white font-sans max-w-[900px] mx-auto p-4 min-h-screen selection:bg-zinc-700">
      <h1 className="text-2xl font-bold text-center my-4">🎲 運ゲーダンジョン</h1>

      {/* ===== タイトル画面 ===== */}
      {screen === "start" && (
        <div className="text-center mt-12 space-y-6">
          <div className="max-w-xs mx-auto space-y-2">
            <label className="block text-zinc-400 text-sm">冒険者名</label>
            <input
              type="text"
              value={inputName}
              onChange={(e) => setInputName(e.target.value)}
              className="bg-zinc-900 border border-zinc-700 rounded p-2 text-lg w-full text-center focus:outline-none focus:border-zinc-500"
            />
          </div>
          <div className="flex flex-col sm:flex-row justify-center gap-3">
            <button onClick={startGame} className="bg-white text-black font-semibold px-6 py-2.5 rounded-lg text-lg shadow hover:bg-zinc-200 transition">
              冒険開始
            </button>
            <button onClick={() => setScreen("ranking")} className="bg-zinc-900 border border-zinc-700 text-sky-400 px-5 py-2.5 rounded-lg text-sm hover:bg-zinc-800 transition">
              🏆 ランキングを見る
            </button>
          </div>
          <div className="pt-4">
            <button onClick={handleShare} className="bg-gradient-to-r from-indigo-600 to-purple-600 text-white px-6 py-2.5 rounded-lg text-sm font-medium hover:from-indigo-500 hover:to-purple-500 transition shadow-lg">
              📤 友達に教える
            </button>
          </div>
        </div>
      )}

      {/* ===== ランキング画面 ===== */}
      {screen === "ranking" && (
        <div className="mt-6 p-6 bg-zinc-900/60 border border-zinc-800 rounded-xl max-w-lg mx-auto text-center">
          <h2 className="text-sky-300 text-xl font-bold mb-4">🏆 ランキング</h2>
          <div className="space-y-2 mb-6 text-left">
            {getRanking().length === 0 ? (
              <p className="text-zinc-500 text-center py-4">まだ記録がありません</p>
            ) : (
              getRanking().map((r, i) => {
                const medal = i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `${i + 1}`;
                return (
                  <div key={i} className={`flex justify-between items-center p-2 px-3 rounded-lg bg-zinc-950 border border-zinc-900 ${myRankIndex === i ? "bg-yellow-950/40 border-yellow-700/60" : ""}`}>
                    <span className={`w-8 font-bold ${i === 0 ? "text-yellow-400" : i === 1 ? "text-zinc-300" : i === 2 ? "text-amber-600" : "text-zinc-500"}`}>{medal}</span>
                    <span className="flex-1 font-medium mx-2 truncate">{r.name}</span>
                    <span className="text-yellow-400 font-bold">{r.score.toLocaleString()}pt</span>
                    <span className="text-xs text-zinc-500 ml-3">Lv{r.level} {r.floor}F 💀{r.bossKills}</span>
                  </div>
                );
              })
            )}
          </div>
          <button onClick={() => { setScreen("start"); setMyRankIndex(-1); }} className="bg-zinc-800 text-zinc-300 border border-zinc-700 px-5 py-2 rounded-lg text-sm hover:bg-zinc-700 transition">
            ← タイトルへ戻る
          </button>
        </div>
      )}

      {/* ===== ゲーム画面 ===== */}
      {screen === "game" && (
        <div className="space-y-3">
          <div className="flex justify-between bg-zinc-900 border border-zinc-800 p-3 px-4 rounded-xl text-sm font-semibold text-zinc-300">
            <span>地下 <span className="text-white font-bold">{player.floor}</span> 層</span>
            <span>Lv <span className="text-white font-bold">{player.level}</span></span>
            <span>ボス撃破 <span className="text-red-400 font-bold">{player.bossKills}</span></span>
          </div>

          {eventDisplay && (
            <div className="bg-zinc-900 border border-zinc-800 p-4 rounded-xl text-center shadow-inner">
              <div className="text-6xl my-2">{enemy ? enemy.emoji : eventDisplay.emoji}</div>
              <div className="font-bold text-lg mb-2">{enemy ? enemy.name : eventDisplay.name}</div>
              {enemy && (
                <div className="max-w-xs mx-auto">
                  <div className="w-full h-4 bg-zinc-800 rounded-full overflow-hidden border border-zinc-700">
                    <div className="h-full bg-green-500 transition-all duration-300" style={{ width: `${(enemy.hp / enemy.maxHp) * 100}%` }} />
                  </div>
                  <div className="text-xs text-zinc-400 mt-1">{Math.floor(enemy.hp)} / {enemy.maxHp}</div>
                </div>
              )}
            </div>
          )}

          {/* プレイヤー情報 */}
          <div className="bg-zinc-900 border border-zinc-800 p-4 rounded-xl text-center space-y-3">
            {/* HP割合で顔アイコンを変化 */}
            <div className="text-4xl transition-all duration-500">
              {getPlayerEmoji(player.hp, player.maxHp)}
            </div>
            <div className="font-bold text-zinc-200">{player.name}</div>

            <div className="max-w-md mx-auto">
              <div className="w-full h-5 bg-zinc-800 rounded-full overflow-hidden border border-zinc-700">
                <div
                  className={`h-full transition-all duration-300 ${
                    player.hp / player.maxHp > 0.6 ? "bg-green-500" :
                    player.hp / player.maxHp > 0.3 ? "bg-yellow-500" :
                    player.hp / player.maxHp > 0.1 ? "bg-orange-500" :
                    "bg-red-600"
                  }`}
                  style={{ width: `${(player.hp / player.maxHp) * 100}%` }}
                />
              </div>
              <div className="text-xs text-zinc-400 mt-1">{Math.max(0, Math.floor(player.hp))} / {player.maxHp}</div>
            </div>

            <div className="flex justify-around text-sm pt-1 border-t border-zinc-800/60 max-w-md mx-auto">
              <div>攻撃: <span className="font-bold text-red-400">{player.atk}</span></div>
              <div>防御: <span className="font-bold text-blue-400">{player.def}</span></div>
              <div>運: <span className="font-bold text-yellow-400">{player.luck}</span></div>
            </div>

            <div className="text-xs text-zinc-400 bg-zinc-950 p-2 rounded-lg border border-zinc-800 max-w-xs mx-auto text-left space-y-1">
              <div>⚔️ 武器: <span className="text-zinc-200 font-medium">{player.weapon}</span></div>
              <div>🛡️ 防具: <span className="text-zinc-200 font-medium">{player.armor}</span></div>
              <div>💍 装飾品1: <span className="text-zinc-200 font-medium">{player.accessory1}</span></div>
              <div>💎 装飾品2: <span className="text-zinc-200 font-medium">{player.accessory2}</span></div>
            </div>
          </div>

          {/* ログエリア */}
          <div ref={logBoxRef} className="bg-black border border-zinc-800 rounded-xl h-[240px] overflow-y-auto p-3 font-mono text-sm space-y-1.5">
            {logs.map((log, index) => (
              <div key={index} className="border-b border-zinc-900/50 pb-1 text-zinc-300 last:border-0">{log}</div>
            ))}
          </div>

          {/* 探索ボタン */}
          <div className="text-center pt-2">
            <button
              onClick={handleExplore}
              disabled={inBattle || showLevelUp || swapModal.active || scrollModal.active || accSelectModal.active}
              className="w-full sm:w-64 h-12 bg-sky-600 text-white font-bold rounded-xl text-lg shadow-lg hover:bg-sky-500 disabled:bg-zinc-800 disabled:text-zinc-600 disabled:cursor-not-allowed transition"
            >
              {inBattle ? "戦闘中..." : "探索する"}
            </button>
          </div>

          {/* レベルアップ */}
          {showLevelUp && (
            <div className="mt-4 p-4 bg-zinc-900 border border-yellow-600/40 rounded-xl text-center space-y-2">
              <h3 className="text-yellow-400 font-bold text-base">✨ レベルアップ！ステータスUPを選択</h3>
              <div className="grid grid-cols-2 gap-2 max-w-sm mx-auto">
                <button onClick={() => handleLevelUpStat("hp")} className="bg-zinc-800 hover:bg-zinc-700 text-sm p-2 rounded-lg border border-zinc-700">HP +20</button>
                <button onClick={() => handleLevelUpStat("atk")} className="bg-zinc-800 hover:bg-zinc-700 text-sm p-2 rounded-lg border border-zinc-700">攻撃 +3</button>
                <button onClick={() => handleLevelUpStat("def")} className="bg-zinc-800 hover:bg-zinc-700 text-sm p-2 rounded-lg border border-zinc-700">防御 +2</button>
                <button onClick={() => handleLevelUpStat("luck")} className="bg-zinc-800 hover:bg-zinc-700 text-sm p-2 rounded-lg border border-zinc-700">運 +2</button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===== ゲームオーバー ===== */}
      {screen === "gameover" && (
        <div className="text-center mt-12 bg-red-950/20 border-2 border-red-900/60 rounded-2xl p-6 max-w-md mx-auto space-y-4">
          <h2 className="text-red-500 font-extrabold text-3xl tracking-wide">☠️ GAME OVER</h2>
          <div className="text-5xl">👼</div>
          <div className="text-2xl text-yellow-400 font-bold font-mono">🏅 {finalScore.toLocaleString()} pt</div>
          <p className="text-sm text-zinc-400 leading-relaxed bg-zinc-950/60 p-3 rounded-xl border border-zinc-900">
            地下{player.floor}層 ／ Lv{player.level} <br />
            ボス撃破：{player.bossKills}回 ／ 強化成功：{player.enhanceCount}回
          </p>
          <div className="text-lg font-semibold text-sky-400">
            {myRankIndex === -1 ? "圏外…また挑戦しよう！" :
             myRankIndex === 0 ? "🥇 1位！新記録！" :
             myRankIndex === 1 ? "🥈 2位！" :
             myRankIndex === 2 ? "🥉 3位！" :
             `🏆 ${myRankIndex + 1}位にランクイン！`}
          </div>
          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
            <button onClick={() => { setScreen("start"); setMyRankIndex(-1); }} className="bg-zinc-900 border border-zinc-700 text-white px-6 py-2.5 rounded-xl font-medium hover:bg-zinc-800 transition">
              🏠 タイトルへ戻る
            </button>
            <button onClick={handleShare} className="bg-gradient-to-r from-indigo-600 to-purple-600 text-white px-6 py-2.5 rounded-xl font-medium hover:from-indigo-500 hover:to-purple-500 transition">
              📤 結果をシェア
            </button>
          </div>
        </div>
      )}

      {/* ===== モーダル群 ===== */}

      {/* A. アクセサリースロット選択モーダル */}
      {accSelectModal.active && accSelectModal.item && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50">
          <div className="bg-zinc-900 border border-zinc-700 rounded-xl p-5 max-w-sm w-full space-y-4 shadow-2xl">
            <h3 className="text-yellow-100 font-bold text-lg text-center">
              {accSelectModal.item.emoji} {accSelectModal.item.name}
            </h3>
            <p className="text-xs text-zinc-400 text-center">どちらと入れ替えますか？</p>
            <div className="space-y-2">
              {renderAccSlotOption("accessory1", accSelectModal.item)}
              {renderAccSlotOption("accessory2", accSelectModal.item)}
            </div>
            <button
              onClick={() => accSelectModal.onDone?.(null)}
              className="w-full bg-zinc-800 border border-zinc-700 text-zinc-400 py-2 rounded-lg text-sm hover:bg-zinc-700 transition"
            >
              捨てる
            </button>
          </div>
        </div>
      )}

      {/* B. 装備交換・合成モーダル */}
      {swapModal.active && swapModal.item && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50">
          <div className="bg-zinc-900 border border-zinc-700 rounded-xl p-5 max-w-sm w-full text-center space-y-4 shadow-2xl">
            <h3 className="text-yellow-100 font-bold text-lg">
              {swapModal.isMerge ? "⚗️ 合成" : `${swapModal.item.emoji} ${swapModal.item.name} を入手！`}
            </h3>
            {renderSwapModalContent()}
            <div className="flex gap-2 justify-center pt-2">
              <button
                onClick={() => swapModal.onDone?.(true)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition border ${swapModal.isMerge ? "bg-yellow-800 border-yellow-600 text-yellow-100 hover:bg-yellow-700" : "bg-emerald-800 border-emerald-600 text-emerald-100 hover:bg-emerald-700"}`}
              >
                {swapModal.isMerge ? "⚗️ 合成する" : "はい（交換する）"}
              </button>
              <button
                onClick={() => swapModal.onDone?.(false)}
                className="bg-zinc-800 border border-zinc-700 text-zinc-300 px-4 py-2 rounded-lg text-sm font-medium hover:bg-zinc-700 transition"
              >
                {swapModal.isMerge ? "しない（捨てる）" : "いいえ（このまま）"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* C. 巻物強化モーダル */}
      {scrollModal.active && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50">
          <div className="bg-zinc-900 border-2 border-indigo-900/80 rounded-xl p-5 max-w-sm w-full text-center space-y-4 shadow-2xl">
            <h3 className="text-indigo-300 font-bold text-lg">📜 装備強化巻物</h3>

            {scrollModal.phase === 1 && (
              <>
                <p className="text-xs text-zinc-400 text-left leading-relaxed bg-zinc-950 p-2.5 border border-zinc-800 rounded-lg">
                  装備に使用すると <b className="text-green-400">60%</b> の確率で強化（装備の効果を<b className="text-green-400">10%アップ</b>）されます。<br />
                  <b className="text-red-400">40%</b> の確率で装備が<b className="text-red-400">破壊</b>されます。
                </p>
                <div className="flex gap-2 justify-center">
                  <button onClick={() => setScrollModal(prev => ({ ...prev, phase: 2 }))} className="bg-indigo-800 border border-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700 transition">使う</button>
                  <button onClick={() => { addLog("📜 強化巻物を捨てた"); setScrollModal({ active: false, phase: 1, resultText: "" }); }} className="bg-zinc-800 border border-zinc-700 text-zinc-400 px-4 py-2 rounded-lg text-sm font-medium hover:bg-zinc-700 transition">捨てる</button>
                </div>
              </>
            )}

            {scrollModal.phase === 2 && (
              <div className="space-y-2">
                <p className="text-sm text-indigo-200">強化する装備を選んでください</p>
                <div className="flex flex-col gap-1.5 max-w-xs mx-auto">
                  {EQUIP_SLOT_DEFS.filter(e => player[e.slot] !== "なし").map((e, idx) => {
                    const base = findBaseItem(player[e.slot]);
                    const sv = base && base.stat !== "special" ? calcEquipStat(player[e.slot], base) : 0;
                    const bonus = Math.max(1, Math.round(sv * 0.1));
                    const sl = e.stat === "atk" ? "攻撃" : e.stat === "def" ? "防御" : "運";
                    const level = getEnhanceLevel(player[e.slot]);
                    return (
                      <button
                        key={idx}
                        onClick={() => handleApplyScroll(e)}
                        className="bg-zinc-950 border border-zinc-800 hover:border-indigo-600 text-zinc-200 text-xs p-2.5 rounded-lg text-left font-mono transition"
                      >
                        <div className="font-bold">{e.label}：{player[e.slot]}</div>
                        {base && base.stat !== "special" && (
                          <div className="text-indigo-400 mt-0.5">{sl} +{sv} → +{sv + bonus}（+{bonus}）</div>
                        )}
                        {base && base.stat === "special" && (
                          <div className="text-purple-400 mt-0.5">特殊効果（強化不可）</div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {scrollModal.phase === 3 && (
              <div className="space-y-4">
                <div className="whitespace-pre-line font-medium text-sm text-zinc-200 bg-zinc-950 p-3 rounded-lg border border-zinc-800">
                  {scrollModal.resultText}
                </div>
                <button onClick={() => setScrollModal({ active: false, phase: 1, resultText: "" })} className="bg-zinc-800 text-white border border-zinc-700 px-5 py-2 rounded-lg text-sm hover:bg-zinc-700 transition">
                  閉じる
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
