import React, { useState, useEffect, useMemo, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useRewardStore } from '../../stores/rewards/useRewardStore'
import { useProgress } from '../../contexts/ProgressContext'
import { wordBank } from '../../services/wordBank'
import GameStats, {
  GAME_STATS_EVENT,
  DAILY_CHALLENGE_TARGET,
  DAILY_CHALLENGE_REWARD,
  medalFor,
  MEDAL_ICON,
  type Medal,
} from '../../services/games/GameStats'
import { AchievementsService } from '../../services/rewards/AchievementsService'
import Button from '../../components/common/Button'
import {
  BonusGame,
  WordRace,
  MemoryMatch,
  BalloonPop,
  WordScramble,
  SpellSprint,
  ShapeCatcher,
  SpellingAdventure,
  PatternMemory,
  RhythmTap,
  MemoryGrid,
  ReactionTest,
  PatternSequencer,
  ColorMixer,
  MathPuzzle,
  MusicComposer,
  PhysicsPuzzle,
  PuzzleSlider,
  WordBuilder,
  MissingLetter,
  SpellingCheck,
  RescueTheBee,
  WordSearch,
  BeeCatch,
  WordChef,
  AbcOrder,
  TypoDetective,
  MysteryPicture,
  SecretCode,
  GhostWord,
  WordMachine,
  DragonDuel,
  WordWhack,
  WordFishing,
  RhymeTime,
  SpellTower,
  WordSort,
  ParrotParty,
  StoryBuilder,
  TreasureTrail,
  HomophoneHero,
  WordFamily,
  SyllableClap,
  DefinitionDetective,
  VowelRescue,
  DoubleTrouble,
  OnStage,
  CaterpillarCrawl,
  SpellTacToe,
  CrissCross,
  WordJigsaw,
  WordLock,
  BeeBingo,
  HoneyFlight,
  PrizeWheel,
  BibleTriviaEnhanced,
  BibleMemorizer
} from '../../components/games'
import BibleApiDashboard from '../../components/bible/BibleApiDashboard'
import Celebration, { CelebrationData } from '../../components/common/Celebration'
import ReviewSchedule from '../../services/progress/ReviewSchedule'
import { FREE_GAMES } from '../../services/progress/LearningFlow'
import sfx from '../../components/games/shared/sfx'
import { pickGameOfTheDay, recommendNext } from '../../services/games/gameOfTheDay'
import './GameCenter.css'
import ActivityFrame from '../../components/common/ActivityFrame'
import { usePreferences } from '../../hooks/usePreferences'
import { MAX_GAME_STARS } from '../../services/rewards/rules'

// Off-topic mini-games (reflex/memory/art/math/music/physics) are hidden so the
// Games hub stays focused on spelling & words. Their code remains for later.
/** The most stars one finished game can pay, before Game of the Day doubles it. */

const HIDDEN_GAMES = new Set([
  'bonus', 'shape-catcher', 'pattern-memory', 'rhythm-tap', 'memory-grid',
  'reaction-test', 'pattern-sequencer', 'color-mixer', 'math-puzzle',
  'music-composer', 'physics-puzzle', 'puzzle-slider',
])

type GameMode =
  | 'bonus' | 'word-race' | 'memory-match' | 'balloon-pop'
  | 'word-scramble' | 'spell-sprint' | 'shape-catcher' | 'spelling-adventure'
  | 'pattern-memory' | 'rhythm-tap' | 'memory-grid' | 'reaction-test'
  | 'pattern-sequencer' | 'color-mixer' | 'math-puzzle' | 'music-composer'
  | 'physics-puzzle' | 'puzzle-slider'
  | 'word-builder' | 'missing-letter'
  | 'spelling-check' | 'rescue-the-bee'
  | 'word-search' | 'bee-catch'
  | 'word-chef' | 'abc-order'
  | 'typo-detective' | 'mystery-picture' | 'secret-code' | 'ghost-word'
  | 'word-machine' | 'dragon-duel' | 'word-whack' | 'word-fishing' | 'rhyme-time'
  | 'spell-tower' | 'word-sort' | 'parrot-party' | 'story-builder' | 'treasure-trail'
  | 'homophone-hero' | 'word-family' | 'syllable-clap' | 'definition-detective'
  | 'vowel-rescue' | 'double-trouble' | 'on-stage'
  | 'caterpillar-crawl' | 'spell-tac-toe' | 'criss-cross' | 'word-jigsaw'
  | 'word-lock' | 'bee-bingo' | 'honey-flight'
  | 'bible-trivia' | 'bible-memorizer'
  | null

/** How the hub groups games so a child can find the kind of play they're after. */
type Category = 'spelling' | 'listen' | 'arcade' | 'think' | 'bible'

interface GameCard {
  id: string
  title: string
  description: string
  icon: string
  color: string
  duration: string
  category: Category
  /** freshly added — flagged in the grid until the child opens it once */
  isNew?: boolean
  unlocked: boolean
}

const FILTERS: { id: Category | 'all' | 'favorites'; label: string; icon: string }[] = [
  { id: 'all', label: 'All games', icon: '🎮' },
  { id: 'favorites', label: 'Favorites', icon: '⭐' },
  { id: 'spelling', label: 'Spelling', icon: '✏️' },
  { id: 'listen', label: 'Listening', icon: '👂' },
  { id: 'arcade', label: 'Arcade', icon: '🕹️' },
  { id: 'think', label: 'Puzzles', icon: '🧠' },
  { id: 'bible', label: 'Bible', icon: '✝️' },
]

const GameCenter: React.FC = () => {
  const location = useLocation()
  const [preferences, setPreferences] = usePreferences()
  const [showLocked, setShowLocked] = useState(false)
  const navigate = useNavigate()
  const [activeGame, setActiveGame] = useState<GameMode>(null)

  // While a game is on screen the bottom bar steps aside: games put their
  // "Nearly!" and "Nailed it!" at the bottom, and on a short screen the bar
  // sat right on top of them. "← Back to Games" is the way out meanwhile.
  useEffect(() => {
    if (!activeGame) return
    document.body.classList.add('playing-game')
    return () => document.body.classList.remove('playing-game')
  }, [activeGame])
  const [celebration, setCelebration] = useState<CelebrationData | null>(null)
  const [filter, setFilter] = useState<Category | 'all' | 'favorites'>('all')
  // Bumped whenever a best score, favourite or daily play is written, so the
  // cards below always show what actually happened.
  const [statsTick, setStatsTick] = useState(0)
  const { addStars } = useRewardStore()
  const { learningFlow } = useProgress()

  useEffect(() => {
    const bump = () => setStatsTick((t) => t + 1)
    window.addEventListener(GAME_STATS_EVENT, bump)
    return () => window.removeEventListener(GAME_STATS_EVENT, bump)
  }, [])

  const bests = useMemo(() => GameStats.getAllBests(), [statsTick])
  const favorites = useMemo(() => GameStats.getFavorites(), [statsTick])
  const challenge = useMemo(() => GameStats.getDailyChallenge(), [statsTick])
  const seen = useMemo(() => GameStats.getSeen(), [statsTick])
  const plays = useMemo(() => GameStats.getAllPlays(), [statsTick])
  const gridRef = useRef<HTMLDivElement>(null)
  // What to try after finishing something, shown beside the celebration.
  const [nextUp, setNextUp] = useState<{ id: string; title: string; icon: string } | null>(null)
  // A game a shortcut (Home, the Bible page) asked for that isn't open yet.
  const [refused, setRefused] = useState<string | null>(null)

  // Every opened game gets its own session, and pays out at most once and only
  // while it is still the game on screen. Several older games finish on
  // untracked timers: without this, a game left early paid out anyway, a
  // "Return to menu" button plus its timer paid twice, and a stray timer from
  // one game could close the next game a second after it opened.
  const session = useRef(0)
  const paidSession = useRef(-1)
  const startSession = () => {
    session.current += 1
  }

  // Games practise what the child has ALREADY studied — nothing else. Feeding a
  // game words a child has never met turns practice into a guessing exercise
  // and pollutes the review scheduler with words they were never taught.
  const MIN_GAME_WORDS = 4

  const selectedWords = useMemo(() => {
    const shuffled = <T,>(a: T[]): T[] => [...a].sort(() => 0.5 - Math.random())
    // Games spell words letter by letter, so only plain a-z words of a sane
    // length are usable. Anything else (hyphens, accents, 1-2 letters) would
    // break a game's own filter and leave it stuck on an empty screen.
    const playable = (w: { word: string }) => /^[a-z]+$/i.test(w.word) && w.word.length >= 3

    // Everything the child has actually studied: met in a lesson, or spelled.
    const studiedIds = new Set([
      ...learningFlow.getWordsLearnedTotal(),
      ...learningFlow.getWordsSpelledTotal(),
    ])

    const studied = [...studiedIds]
      .map((id) => wordBank.getWordById(id))
      .filter((w): w is NonNullable<typeof w> => !!w && playable(w))

    // No top-up from the wider bank: if they have not learned enough words yet,
    // the hub keeps the games shut rather than handing over strangers.
    return shuffled(studied).slice(0, 60)
    // activeGame in deps → a fresh shuffle each time a game is opened.
  }, [learningFlow, activeGame])

  const quizPassed = learningFlow.isDailyQuizPassed()
  const weeklyCount = learningFlow.getWeeklyQuizWordIds().filter((id) => !!wordBank.getWordById(id)).length
  // Count words the quiz can actually ASK. Word ids are positional, so a saved
  // id could stop resolving; counting raw ids here would promise a quiz that
  // then says "no words" — leaving the games locked with no way through.
  const learnedCount = learningFlow
    .getWordsLearnedTotal()
    .filter((id) => !!wordBank.getWordById(id)).length

  // Enough studied words to fill a game? Bible and reflex games don't use the
  // word list, so they are never gated on it.
  const enoughWords = selectedWords.length >= MIN_GAME_WORDS
  // Why the games are shut, so a child is told what to do rather than just "no".
  const lockedReason = learningFlow.gamesLockedReason()
  const reviewDueCount = ReviewSchedule.dueCount()
  const wordlessGames = new Set([
    'bible-trivia', 'bible-memorizer', 'bonus', 'shape-catcher', 'pattern-memory',
    'rhythm-tap', 'memory-grid', 'reaction-test', 'pattern-sequencer', 'color-mixer',
    'math-puzzle', 'music-composer', 'physics-puzzle', 'puzzle-slider',
    'homophone-hero', 'word-family',
  ])

  const rawGames: GameCard[] = [
    {
      id: 'bonus',
      title: '🎁 Bonus Game',
      description: 'Tap everything! 15 seconds of fun',
      icon: '🎯',
      color: '#FF6B6B',
      duration: '15s',
      category: 'arcade' as Category,
      unlocked: learningFlow.isGameUnlocked('bonus')
    },
    {
      id: 'word-race',
      title: '🏃 Word Race',
      description: 'Catch falling words before they hit the ground',
      icon: '📝',
      color: '#4ECDC4',
      duration: '60s',
      category: 'arcade' as Category,
      unlocked: learningFlow.isGameUnlocked('word-race')
    },
    {
      id: 'memory-match',
      title: '🧠 Memory Match',
      description: 'Match words with their meanings',
      icon: '🎴',
      color: '#FFD166',
      duration: 'Unlimited',
      category: 'think' as Category,
      unlocked: learningFlow.isGameUnlocked('memory-match')
    },
    {
      id: 'word-builder',
      title: '🧱 Word Builder',
      description: 'Tap the letters in order to build the word',
      icon: '🧱',
      color: '#8338EC',
      duration: '5 words',
      category: 'spelling' as Category,
      unlocked: learningFlow.isGameUnlocked('word-builder')
    },
    {
      id: 'missing-letter',
      title: '🔡 Missing Letter',
      description: 'Pick the letter that completes the word',
      icon: '🔡',
      color: '#0EA5E9',
      duration: '6 words',
      category: 'spelling' as Category,
      unlocked: learningFlow.isGameUnlocked('missing-letter')
    },
    {
      id: 'spelling-check',
      title: '🔍 Spelling Check',
      description: 'Hear the word, tap the correct spelling',
      icon: '🔍',
      color: '#EF476F',
      duration: '6 words',
      category: 'listen' as Category,
      unlocked: learningFlow.isGameUnlocked('spelling-check')
    },
    {
      id: 'rescue-the-bee',
      title: '🐝 Rescue the Bee',
      description: 'Guess the letters to spell the word',
      icon: '🐝',
      color: '#F4A300',
      duration: '5 words',
      category: 'spelling' as Category,
      unlocked: learningFlow.isGameUnlocked('rescue-the-bee')
    },
    {
      id: 'word-search',
      title: '🔎 Word Search',
      description: 'Find the hidden words in the grid',
      icon: '🔎',
      color: '#06B6A4',
      duration: '5 words',
      category: 'think' as Category,
      unlocked: learningFlow.isGameUnlocked('word-search')
    },
    {
      id: 'bee-catch',
      title: '🐝 Bee Catch',
      description: 'Tap the buzzing letters in order!',
      icon: '🐝',
      color: '#FF8C42',
      duration: '60s',
      category: 'arcade' as Category,
      unlocked: learningFlow.isGameUnlocked('bee-catch')
    },
    {
      id: 'word-chef',
      title: '🍲 Word Chef',
      description: 'Cook up as many words as you can!',
      icon: '🍲',
      color: '#E85D75',
      duration: '90s',
      category: 'spelling' as Category,
      unlocked: learningFlow.isGameUnlocked('word-chef')
    },
    {
      id: 'abc-order',
      title: '🔤 ABC Order',
      description: 'Tap the words in alphabet order',
      icon: '🔤',
      color: '#7C5CFF',
      duration: '4 rounds',
      category: 'think' as Category,
      unlocked: learningFlow.isGameUnlocked('abc-order')
    },
    {
      id: 'typo-detective',
      title: '🕵️ Typo Detective',
      description: 'One word is spelled wrong — catch it!',
      icon: '🕵️',
      color: '#5B7CFA',
      duration: '5 cases',
      category: 'think' as Category,
      unlocked: learningFlow.isGameUnlocked('typo-detective')
    },
    {
      id: 'mystery-picture',
      title: '🖼️ Mystery Picture',
      description: 'Spell words to uncover a hidden picture',
      icon: '🖼️',
      color: '#20C997',
      duration: '6 words',
      category: 'spelling' as Category,
      unlocked: learningFlow.isGameUnlocked('mystery-picture')
    },
    {
      id: 'secret-code',
      title: '🔐 Secret Code',
      description: 'Crack the number code to find the word',
      icon: '🔐',
      color: '#845EF7',
      duration: '5 codes',
      category: 'think' as Category,
      unlocked: learningFlow.isGameUnlocked('secret-code')
    },
    {
      id: 'ghost-word',
      title: '🙈 Peek & Spell',
      description: 'Peek at the word, then spell it from memory',
      icon: '🙈',
      color: '#748FFC',
      duration: '5 words',
      category: 'spelling' as Category,
      unlocked: learningFlow.isGameUnlocked('ghost-word')
    },
    {
      id: 'caterpillar-crawl',
      title: '🐛 Caterpillar Crawl',
      description: 'Steer the caterpillar to munch the letters in order',
      icon: '🐛',
      color: '#51CF66',
      duration: '4 words',
      category: 'arcade' as Category,
      isNew: true,
      unlocked: learningFlow.isGameUnlocked('caterpillar-crawl')
    },
    {
      id: 'spell-tac-toe',
      title: '⭕ Spell-Tac-Toe',
      description: 'Spell a word to claim a square — get three in a row!',
      icon: '⭕',
      color: '#339AF0',
      duration: '1 match',
      category: 'think' as Category,
      isNew: true,
      unlocked: learningFlow.isGameUnlocked('spell-tac-toe')
    },
    {
      id: 'criss-cross',
      title: '✏️ Criss-Cross',
      description: 'A mini crossword made from your own words',
      icon: '✏️',
      color: '#FAB005',
      duration: '5 words',
      category: 'think' as Category,
      isNew: true,
      unlocked: learningFlow.isGameUnlocked('criss-cross')
    },
    {
      id: 'word-jigsaw',
      title: '🧩 Word Jigsaw',
      description: 'Snap the word together — watch out for fake pieces!',
      icon: '🧩',
      color: '#E64980',
      duration: '6 words',
      category: 'spelling' as Category,
      isNew: true,
      unlocked: learningFlow.isGameUnlocked('word-jigsaw')
    },
    {
      id: 'word-lock',
      title: '🔒 Word Lock',
      description: 'Have a go — every try shows which letters fit',
      icon: '🔒',
      color: '#7950F2',
      duration: '4 words',
      category: 'spelling' as Category,
      isNew: true,
      unlocked: learningFlow.isGameUnlocked('word-lock')
    },
    {
      id: 'bee-bingo',
      title: '🐝 Bee Bingo',
      description: 'Hear the call, find the word — spot the sneaky misspellings!',
      icon: '🐝',
      color: '#F59F00',
      duration: '2 cards',
      category: 'listen' as Category,
      isNew: true,
      unlocked: learningFlow.isGameUnlocked('bee-bingo')
    },
    {
      id: 'honey-flight',
      title: '🌼 Honey Flight',
      description: 'Fly the bee through the flowers that spell the word',
      icon: '🌼',
      color: '#40C057',
      duration: '4 words',
      category: 'arcade' as Category,
      isNew: true,
      unlocked: learningFlow.isGameUnlocked('honey-flight')
    },
    {
      id: 'word-machine',
      title: '⚙️ Word Machine',
      description: 'Feed in one word — out come boxes, babies, mice!',
      icon: '⚙️',
      color: '#3AB795',
      duration: '6 words',
      category: 'spelling' as Category,
      isNew: true,
      unlocked: learningFlow.isGameUnlocked('word-machine')
    },
    {
      id: 'dragon-duel',
      title: '🦁 Daniel’s Lions',
      description: 'Spell each word to calm the lions, like brave Daniel',
      icon: '🦁',
      color: '#E03131',
      duration: 'Boss fight',
      category: 'spelling' as Category,
      isNew: true,
      unlocked: learningFlow.isGameUnlocked('dragon-duel')
    },
    {
      id: 'word-whack',
      title: '🔨 Word Whack',
      description: 'Bonk the bugs holding misspelled words!',
      icon: '🔨',
      color: '#FF922B',
      duration: '45s',
      category: 'arcade' as Category,
      isNew: true,
      unlocked: learningFlow.isGameUnlocked('word-whack')
    },
    {
      id: 'word-fishing',
      title: '🎣 Word Fishing',
      description: 'Hook the fish with the missing word ending',
      icon: '🎣',
      color: '#1C7ED6',
      duration: '6 words',
      category: 'listen' as Category,
      isNew: true,
      unlocked: learningFlow.isGameUnlocked('word-fishing')
    },
    {
      id: 'rhyme-time',
      title: '🎤 Rhyme Time',
      description: 'Find the word that rhymes — use your ears!',
      icon: '🎤',
      color: '#BE4BDB',
      duration: '6 rounds',
      category: 'listen' as Category,
      isNew: true,
      unlocked: learningFlow.isGameUnlocked('rhyme-time')
    },
    {
      id: 'spell-tower',
      title: '🏰 Spell Tower',
      description: 'Every word you spell builds another floor',
      icon: '🏰',
      color: '#F59F00',
      duration: '8 floors',
      category: 'spelling' as Category,
      isNew: true,
      unlocked: learningFlow.isGameUnlocked('spell-tower')
    },
    {
      id: 'word-sort',
      title: '🧺 Word Sort',
      description: 'Drop each word in the basket where it belongs',
      icon: '🧺',
      color: '#12B886',
      duration: '10 words',
      category: 'think' as Category,
      isNew: true,
      unlocked: learningFlow.isGameUnlocked('word-sort')
    },
    {
      id: 'parrot-party',
      title: '🦜 Parrot Party',
      description: 'Polly says… now say the words back in order!',
      icon: '🦜',
      color: '#40C057',
      duration: '6 rounds',
      category: 'listen' as Category,
      isNew: true,
      unlocked: learningFlow.isGameUnlocked('parrot-party')
    },
    {
      id: 'story-builder',
      title: '📜 Story Builder',
      description: 'Fill the blanks and build your own story',
      icon: '📜',
      color: '#FA5252',
      duration: '4 blanks',
      category: 'think' as Category,
      isNew: true,
      unlocked: learningFlow.isGameUnlocked('story-builder')
    },
    {
      id: 'treasure-trail',
      title: '🗺️ Treasure Trail',
      description: 'Roll the dice, solve puzzles, find the treasure',
      icon: '🗺️',
      color: '#D6336C',
      duration: '12 steps',
      category: 'think' as Category,
      isNew: true,
      unlocked: learningFlow.isGameUnlocked('treasure-trail')
    },
    {
      id: 'homophone-hero',
      title: '🦸 Homophone Hero',
      description: 'Their or there? Pick the right one and learn the trick',
      icon: '🦸',
      color: '#4C6EF5',
      duration: '6 rounds',
      category: 'spelling' as Category,
      isNew: true,
      unlocked: learningFlow.isGameUnlocked('homophone-hero')
    },
    {
      id: 'word-family',
      title: '🏭 Word Family Factory',
      description: 'Build a whole family of words from one ending',
      icon: '🏭',
      color: '#0CA678',
      duration: '3 families',
      category: 'spelling' as Category,
      isNew: true,
      unlocked: learningFlow.isGameUnlocked('word-family')
    },
    {
      id: 'syllable-clap',
      title: '👏 Syllable Clap',
      description: 'Clap out the beats hiding inside a long word',
      icon: '👏',
      color: '#F76707',
      duration: '6 words',
      category: 'listen' as Category,
      isNew: true,
      unlocked: learningFlow.isGameUnlocked('syllable-clap')
    },
    {
      id: 'definition-detective',
      title: '🕵️ Definition Detective',
      description: 'Read the clue and work out which word it means',
      icon: '🕵️',
      color: '#7048E8',
      duration: '6 cases',
      category: 'think' as Category,
      isNew: true,
      unlocked: learningFlow.isGameUnlocked('definition-detective')
    },
    {
      id: 'vowel-rescue',
      title: '🅰️ Vowel Rescue',
      description: 'Every vowel floated away — put them back!',
      icon: '🅰️',
      color: '#F76707',
      duration: '6 words',
      category: 'spelling' as Category,
      isNew: true,
      unlocked: learningFlow.isGameUnlocked('vowel-rescue')
    },
    {
      id: 'double-trouble',
      title: '👯 Double Trouble',
      description: 'Find the letter that comes twice in a row',
      icon: '👯',
      color: '#0CA678',
      duration: '8 words',
      category: 'think' as Category,
      isNew: true,
      unlocked: learningFlow.isGameUnlocked('double-trouble')
    },
    {
      id: 'on-stage',
      title: '🎤 On Stage',
      description: 'Spell it out loud — one letter, no going back!',
      icon: '🎤',
      color: '#D6336C',
      duration: '5 words',
      category: 'spelling' as Category,
      isNew: true,
      unlocked: learningFlow.isGameUnlocked('on-stage')
    },
    {
      id: 'balloon-pop',
      title: '🎈 Balloon Pop',
      description: 'Pop balloons in order to spell words',
      icon: '💥',
      color: '#06D6A0',
      duration: '3 words',
      category: 'arcade' as Category,
      unlocked: learningFlow.isGameUnlocked('balloon-pop')
    },
    {
      id: 'word-scramble',
      title: '🔤 Word Scramble',
      description: 'Unscramble letters to form words',
      icon: '🌀',
      color: '#118AB2',
      duration: '45s',
      category: 'spelling' as Category,
      unlocked: learningFlow.isGameUnlocked('word-scramble')
    },
    {
      id: 'spell-sprint',
      title: '🏃‍♂️ Spell Sprint',
      description: 'Spell at your pace and race a friendly bee',
      icon: '🏃‍♂️',
      color: '#8338EC',
      duration: '8 words',
      category: 'spelling' as Category,
      unlocked: learningFlow.isGameUnlocked('spell-sprint')
    },
    {
      id: 'shape-catcher',
      title: '🔺 Shape Catcher',
      description: 'Catch target shapes (non-spelling)',
      icon: '🎮',
      color: '#FF006E',
      duration: '60s',
      category: 'arcade' as Category,
      unlocked: learningFlow.isGameUnlocked('shape-catcher')
    },
    {
      id: 'spelling-adventure',
      title: '🗺️ Spelling Adventure',
      description: '3D exploration and learning game',
      icon: '🌟',
      color: '#FB5607',
      duration: 'Adventure',
      category: 'arcade' as Category,
      unlocked: learningFlow.isGameUnlocked('spelling-adventure')
    },
    {
      id: 'pattern-memory',
      title: '🧩 Pattern Memory',
      description: 'Remember and repeat the pattern',
      icon: '🧩',
      color: '#FF9F1C',
      duration: '60s',
      category: 'think' as Category,
      unlocked: learningFlow.isGameUnlocked('pattern-memory')
    },
    {
      id: 'rhythm-tap',
      title: '🎵 Rhythm Tap',
      description: 'Tap in rhythm with the music',
      icon: '🎵',
      color: '#2EC4B6',
      duration: '60s',
      category: 'arcade' as Category,
      unlocked: learningFlow.isGameUnlocked('rhythm-tap')
    },
    {
      id: 'memory-grid',
      title: '🔢 Memory Grid',
      description: 'Find the matching pairs in the grid',
      icon: '🔢',
      color: '#E71D36',
      duration: '90s',
      category: 'think' as Category,
      unlocked: learningFlow.isGameUnlocked('memory-grid')
    },
    {
      id: 'reaction-test',
      title: '⚡ Reaction Test',
      description: 'Test your reaction speed',
      icon: '⚡',
      color: '#FF9F1C',
      duration: '30s',
      category: 'arcade' as Category,
      unlocked: learningFlow.isGameUnlocked('reaction-test')
    },
    {
      id: 'pattern-sequencer',
      title: '🧬 Pattern Sequencer',
      description: 'Complete the logical sequence',
      icon: '🧬',
      color: '#7209B7',
      duration: '120s',
      category: 'think' as Category,
      unlocked: learningFlow.isGameUnlocked('pattern-sequencer')
    },
    {
      id: 'color-mixer',
      title: '🎨 Color Mixer',
      description: 'Mix colors to match the target',
      icon: '🎨',
      color: '#3A86FF',
      duration: '60s',
      category: 'think' as Category,
      unlocked: learningFlow.isGameUnlocked('color-mixer')
    },
    {
      id: 'math-puzzle',
      title: '➕ Math Puzzle',
      description: 'Solve simple math problems',
      icon: '➕',
      color: '#8AC926',
      duration: '60s',
      category: 'think' as Category,
      unlocked: learningFlow.isGameUnlocked('math-puzzle')
    },
    {
      id: 'music-composer',
      title: '🎹 Music Composer',
      description: 'Create your own melodies',
      icon: '🎹',
      color: '#FFCA3A',
      duration: 'Unlimited',
      category: 'arcade' as Category,
      unlocked: learningFlow.isGameUnlocked('music-composer')
    },
    {
      id: 'physics-puzzle',
      title: '⚙️ Physics Puzzle',
      description: 'Use physics to solve the puzzle',
      icon: '⚙️',
      color: '#1982C4',
      duration: '120s',
      category: 'think' as Category,
      unlocked: learningFlow.isGameUnlocked('physics-puzzle')
    },
    {
      id: 'puzzle-slider',
      title: '🖼️ Puzzle Slider',
      description: 'Slide tiles to complete the image',
      icon: '🖼️',
      color: '#6A4C93',
      duration: '180s',
      category: 'think' as Category,
      unlocked: learningFlow.isGameUnlocked('puzzle-slider')
    },
    {
      id: 'bible-trivia',
      title: '📖 Bible Trivia',
      description: 'Test your knowledge of the Bible',
      icon: '✝️',
      color: '#FFD700',
      duration: 'Unlimited',
      category: 'bible' as Category,
      unlocked: learningFlow.isGameUnlocked('bible-trivia')
    },
    {
      id: 'bible-memorizer',
      title: '💭 Bible Memorizer',
      description: 'Memorize and fill in the blanks of Bible verses',
      icon: '🧠',
      color: '#4A90E2',
      duration: 'Unlimited',
      category: 'bible' as Category,
      unlocked: learningFlow.isGameUnlocked('bible-memorizer')
    }
  ]

  // A word game with nothing of the child's to practise would have to invent
  // words, so it stays shut until they have studied a few.
  // Chosen from the whole catalogue rather than this child's unlocked set, so
  // two children genuinely see the same game on the same day. Whether they can
  // play it yet is answered by the card itself. Hidden games are left out:
  // openGame refuses them, so featuring one left a "Play it!" that did nothing.
  const gameOfTheDayId = useMemo(
    () => pickGameOfTheDay(rawGames.filter((g) => !HIDDEN_GAMES.has(g.id)).map((g) => g.id)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rawGames.length]
  )

  const games: GameCard[] = rawGames.map((g) =>
    wordlessGames.has(g.id) ? g : { ...g, unlocked: g.unlocked && enoughWords }
  )

  const requestedGame = (location.state as { startGame?: string } | null)?.startGame
  const requestedAllowed = games.some(g => g.id === requestedGame && g.unlocked && !HIDDEN_GAMES.has(g.id))
  useEffect(() => {
    if (!requestedGame) return
    if (requestedAllowed) {
      GameStats.markSeen(requestedGame)
      startSession()
      setActiveGame(requestedGame as GameMode)
    } else if (rawGames.some((g) => g.id === requestedGame && !HIDDEN_GAMES.has(g.id))) {
      // Say why, rather than dropping a child who tapped "Play" onto a grid of
      // locks with no word about the game they asked for.
      setRefused(requestedGame)
    }
    // Consume the shortcut so returning here cannot restart it or bypass a lock.
    navigate(location.pathname, { replace: true, state: null })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedGame, requestedAllowed, location.pathname, navigate])

  const handleGameComplete = (score: number) => {
    const finishedId = activeGame

    // Award stars based on score, doubled for the Game of the Day — but only
    // the first time today, so replaying it is not a star farm. Capped, so a
    // game that happens to score in the thousands (Memory Match, Balloon Pop)
    // doesn't pay fifteen stars while its neighbours pay two.
    const base = Math.min(MAX_GAME_STARS, Math.max(1, Math.floor(score / 100)))
    const doubled = finishedId === gameOfTheDayId && GameStats.claimDailyBonus()
    const starsEarned = doubled ? base * 2 : base
    addStars(starsEarned)

    let newBest = false
    let newMedal: Medal | null = null
    if (finishedId) {
      const result = GameStats.recordScore(finishedId, score)
      newBest = result.isNewBest
      // Crossing 1, 3 or 7 plays of this game earns its next medal.
      const medal = medalFor(result.plays)
      if (medal !== medalFor(result.plays - 1)) newMedal = medal
      // A personal best gets its own fanfare on top of the crowd's applause.
      if (newBest) sfx.fanfare()
      GameStats.recordDailyPlay(finishedId)
      // Counts towards the "play lots of different games" badge.
      AchievementsService.recordGamePlayed(finishedId)
    }

    // Nudge them somewhere they have not been. Computed before the grid
    // re-renders so it reflects what was just played. Never a hidden game:
    // its "Let's go" would do nothing.
    const suggestionId = recommendNext(
      games
        .filter((g) => !HIDDEN_GAMES.has(g.id))
        .map((g) => ({ id: g.id, category: g.category, unlocked: g.unlocked })),
      finishedId,
      GameStats.getSeen()
    )
    const suggestion = games.find((g) => g.id === suggestionId)
    setNextUp(suggestion ? { id: suggestion.id, title: suggestion.title, icon: suggestion.icon } : null)

    setCelebration({
      title: newBest ? '🏆 New best score!' : 'Great job! 🎉',
      message: doubled
        ? `${score} points — and double stars for playing today's game! ⭐`
        : newBest
        ? `${score} points — that's your best ever at this game!`
        : `You scored ${score}!`,
      // Its own line in the celebration, under the score.
      badge: newMedal
        ? `${MEDAL_ICON[newMedal]} New ${newMedal} medal: ${games.find((g) => g.id === finishedId)?.title ?? 'this game'}!`
        : null,
      stars: starsEarned,
    })

    // Return to game selection behind the celebration
    setActiveGame(null)
  }

  const openGame = (id: string) => {
    if (!games.some(g => g.id === id && g.unlocked && !HIDDEN_GAMES.has(g.id))) return
    GameStats.markSeen(id)
    startSession()
    setRefused(null)
    setActiveGame(id as GameMode)
  }

  /** The payout for one session of one game — honoured once, and only while current. */
  const finishFor = (id: number) => (score: number) => {
    if (id !== session.current || paidSession.current === id) return
    paidSession.current = id
    handleGameComplete(score)
  }

  const toggleFavorite = (id: string) => {
    GameStats.toggleFavorite(id)
  }

  const claimChallenge = () => {
    if (!GameStats.claimDailyChallenge()) return
    addStars(DAILY_CHALLENGE_REWARD)
    setCelebration({
      title: 'Daily challenge complete! 🏅',
      message: `You played ${DAILY_CHALLENGE_TARGET} different games today!`,
      stars: DAILY_CHALLENGE_REWARD,
    })
  }

  const handleBackToGames = () => {
    // Leaving ends the session: a timer the game left running can't pay for
    // a game nobody finished.
    startSession()
    setActiveGame(null)
  }

  const visibleGames = games.filter((g) => !HIDDEN_GAMES.has(g.id))

  // How many visible games are still behind today's quiz.
  const lockedCount = visibleGames.filter((g) => !g.unlocked).length

  /**
   * What actually stands between this child and the rest of the games. Every
   * message on this page is worded from this one answer — after the quiz a
   * review can still be due, and "every game is unlocked!" above a grid of
   * locks told a child the opposite of what to do next.
   */
  const blockedBy: 'learn' | 'quiz' | 'review' | 'words' | null =
    learnedCount === 0 && !quizPassed ? 'learn' : lockedReason ?? (!enoughWords && lockedCount > 0 ? 'words' : null)
  const wordsShort = Math.max(MIN_GAME_WORDS - selectedWords.length, 1)
  const reviewAsk =
    reviewDueCount > 0
      ? `practise ${reviewDueCount} word${reviewDueCount === 1 ? '' : 's'} you've learned`
      : 'practise a few words you already know'

  /** Why one card is still shut, pointing at the step that opens it. */
  const lockedBecause = (g: GameCard): string => {
    if (!wordlessGames.has(g.id) && !enoughWords) {
      return `Meet ${wordsShort} more word${wordsShort === 1 ? '' : 's'}${FREE_GAMES.includes(g.id) ? ' and finish today’s learning goal' : ', then pass today’s quiz and any due review'}`
    }
    if (FREE_GAMES.includes(g.id)) return 'Learn today’s words to unlock'
    if (lockedReason === 'review') {
      // A review can be due because specific words are scheduled, or because
      // it has simply been a while. Only the first has a number worth showing.
      return reviewDueCount > 0
        ? `${reviewDueCount} word${reviewDueCount === 1 ? '' : 's'} ready for review — practise them to unlock`
        : 'Time for a quick review to unlock'
    }
    return learnedCount === 0 ? 'Learn some words, then pass today’s quiz' : 'Pass today’s quiz to unlock'
  }

  // Favourites float to the top, then anything brand new, then the usual order.
  const shownGames = visibleGames
    .filter((g) => {
      if (!g.unlocked && !showLocked) return false
      if (filter === 'all') return true
      if (filter === 'favorites') return favorites.includes(g.id)
      return g.category === filter
    })
    .map((g, i) => ({ ...g, order: i }))
    .sort((a, b) => {
      if (a.unlocked !== b.unlocked) return Number(b.unlocked) - Number(a.unlocked)
      const fav = Number(favorites.includes(b.id)) - Number(favorites.includes(a.id))
      if (fav !== 0) return fav
      const fresh = Number(!!b.isNew) - Number(!!a.isNew)
      if (fresh !== 0) return fresh
      return a.order - b.order
    })

  const challengeProgress = Math.min(challenge.games.length, DAILY_CHALLENGE_TARGET)
  const challengeDone = challengeProgress >= DAILY_CHALLENGE_TARGET

  const renderActiveGame = () => {
    const done = finishFor(session.current)
    switch (activeGame) {
      case 'bonus': return <BonusGame onComplete={done} />
      case 'word-race': return <WordRace words={selectedWords} onComplete={done} />
      case 'memory-match': return <MemoryMatch words={selectedWords} onComplete={done} />
      case 'balloon-pop': return <BalloonPop words={selectedWords} onComplete={done} />
      case 'word-scramble': return <WordScramble words={selectedWords} onComplete={done} />
      case 'spell-sprint': return <SpellSprint words={selectedWords} onComplete={done} />
      case 'shape-catcher': return <ShapeCatcher onComplete={done} />
      case 'spelling-adventure': return <SpellingAdventure words={selectedWords} onComplete={done} />
      case 'pattern-memory': return <PatternMemory onComplete={done} />
      case 'rhythm-tap': return <RhythmTap onComplete={done} />
      case 'memory-grid': return <MemoryGrid onComplete={done} />
      case 'reaction-test': return <ReactionTest onComplete={done} />
      case 'pattern-sequencer': return <PatternSequencer onComplete={done} />
      case 'color-mixer': return <ColorMixer onComplete={done} />
      case 'math-puzzle': return <MathPuzzle onComplete={done} />
      case 'music-composer': return <MusicComposer onComplete={done} />
      case 'physics-puzzle': return <PhysicsPuzzle onComplete={done} />
      case 'puzzle-slider': return <PuzzleSlider onComplete={done} />
      case 'word-builder': return <WordBuilder words={selectedWords} onComplete={done} />
      case 'missing-letter': return <MissingLetter words={selectedWords} onComplete={done} />
      case 'spelling-check': return <SpellingCheck words={selectedWords} onComplete={done} />
      case 'rescue-the-bee': return <RescueTheBee words={selectedWords} onComplete={done} />
      case 'word-search': return <WordSearch words={selectedWords} onComplete={done} />
      case 'bee-catch': return <BeeCatch words={selectedWords} onComplete={done} />
      case 'word-chef': return <WordChef words={selectedWords} onComplete={done} />
      case 'abc-order': return <AbcOrder words={selectedWords} onComplete={done} />
      case 'typo-detective': return <TypoDetective words={selectedWords} onComplete={done} />
      case 'mystery-picture': return <MysteryPicture words={selectedWords} onComplete={done} />
      case 'secret-code': return <SecretCode words={selectedWords} onComplete={done} />
      case 'ghost-word': return <GhostWord words={selectedWords} onComplete={done} />
      case 'word-machine': return <WordMachine words={selectedWords} onComplete={done} />
      case 'dragon-duel': return <DragonDuel words={selectedWords} onComplete={done} />
      case 'word-whack': return <WordWhack words={selectedWords} onComplete={done} />
      case 'word-fishing': return <WordFishing words={selectedWords} onComplete={done} />
      case 'rhyme-time': return <RhymeTime words={selectedWords} onComplete={done} />
      case 'spell-tower': return <SpellTower words={selectedWords} onComplete={done} />
      case 'word-sort': return <WordSort words={selectedWords} onComplete={done} />
      case 'parrot-party': return <ParrotParty words={selectedWords} onComplete={done} />
      case 'story-builder': return <StoryBuilder words={selectedWords} onComplete={done} />
      case 'treasure-trail': return <TreasureTrail words={selectedWords} onComplete={done} />
      case 'homophone-hero': return <HomophoneHero onComplete={done} />
      case 'word-family': return <WordFamily onComplete={done} />
      case 'syllable-clap': return <SyllableClap words={selectedWords} onComplete={done} />
      case 'definition-detective': return <DefinitionDetective words={selectedWords} onComplete={done} />
      case 'vowel-rescue': return <VowelRescue words={selectedWords} onComplete={done} />
      case 'double-trouble': return <DoubleTrouble words={selectedWords} onComplete={done} />
      case 'on-stage': return <OnStage words={selectedWords} onComplete={done} />
      case 'caterpillar-crawl': return <CaterpillarCrawl words={selectedWords} onComplete={done} />
      case 'spell-tac-toe': return <SpellTacToe words={selectedWords} onComplete={done} />
      case 'criss-cross': return <CrissCross words={selectedWords} onComplete={done} />
      case 'word-jigsaw': return <WordJigsaw words={selectedWords} onComplete={done} />
      case 'word-lock': return <WordLock words={selectedWords} onComplete={done} />
      case 'bee-bingo': return <BeeBingo words={selectedWords} onComplete={done} />
      case 'honey-flight': return <HoneyFlight words={selectedWords} onComplete={done} />
      case 'bible-trivia': return <BibleTriviaEnhanced onComplete={done} />
      case 'bible-memorizer': return <BibleMemorizer onComplete={done} />
      default: return null
    }
  }

  if (activeGame) {
    const gameInfo = games.find(g => g.id === activeGame)
    const best = bests[activeGame] || 0
    return (
      <div className="game-container">
        <div className="game-header-bar">
          <Button onClick={handleBackToGames} variant="secondary" size="small">
            ← Back to Games
          </Button>
          <h1>{gameInfo?.title || 'Game'}</h1>
          {best > 0 && <span className="game-best-chip">🏆 Best: {best}</span>}
        </div>
        <ActivityFrame onExit={handleBackToGames} instructions={gameInfo?.description} example={gameInfo?.category === 'spelling' ? 'letters' : 'choice'}>{renderActiveGame()}</ActivityFrame>
        <Celebration data={celebration} onClose={() => setCelebration(null)} onDone={() => navigate('/')} closeLabel="Choose another game" />
      </div>
    )
  }

  return (
    <div className="game-center">
      <div className="games-header">
        <h1>🎮 Game Zone</h1>
        <p className="subtitle">Choose a game and practise your words! ⭐</p>

        <div className="stars-display">
          <div className="stars-count">
            <span className="stars-icon">⭐</span>
            <span className="stars-text">Play games to earn stars!</span>
          </div>
          <div className="medal-tally" aria-label="Your game medals">
            {(() => {
              const visible = visibleGames.map((g) => medalFor(plays[g.id] ?? 0))
              const count = (m: Medal) => visible.filter((v) => v === m).length
              const any = visible.filter(Boolean).length
              return any === 0 ? (
                <span>🏅 Finish a game to win its first medal!</span>
              ) : (
                <span>
                  🏅 Medals: {MEDAL_ICON.gold} {count('gold')} · {MEDAL_ICON.silver} {count('silver')} · {MEDAL_ICON.bronze} {count('bronze')}
                  <small>in {any} of {visible.length} games</small>
                </span>
              )
            })()}
          </div>
          <div className="games-tip">
            <span className="tip-icon">💡</span>
            <span className="tip-text">
              {blockedBy === null
                ? 'Today’s quiz is done — every game is unlocked!'
                : blockedBy === 'review'
                ? 'Quiz done! One quick review opens every game.'
                : blockedBy === 'words'
                ? 'Learn a few more words to open the word games.'
                : blockedBy === 'learn'
                ? 'Learn some words, then pass today’s quiz to unlock every game'
                : 'Pass today’s quiz to unlock every game'}
            </span>
          </div>
        </div>
      </div>

      {/* The rule for opening games is told once, by the tip above and the
          daily-gate card below (which has the button), not a third time here. */}
      {/* Optional gift, after the main choices. */}
      <details className="daily-gift"><summary>A little gift 🎁</summary><PrizeWheel /></details>

      {/* A game a shortcut asked for, and why it isn't open yet. */}
      {refused && (() => {
        const asked = games.find((g) => g.id === refused)
        if (!asked || asked.unlocked) return null
        return (
          <div className="shortcut-locked" role="status">
            <span className="shortcut-locked-icon" aria-hidden>🔒</span>
            <p>
              <strong>{asked.title}</strong> isn’t open yet. {lockedBecause(asked)}, and it’s all yours!
            </p>
            <button className="shortcut-locked-close" onClick={() => setRefused(null)} aria-label="Dismiss">✕</button>
          </div>
        )
      })()}

      {/* The daily gate: whatever step is left today, and a button that goes there. */}
      <div className={`daily-gate ${blockedBy === null ? 'done' : ''}`}>
        <div className="daily-gate-icon" aria-hidden>
          {blockedBy === null ? '🏆' : blockedBy === 'review' ? '🧠' : '🔒'}
        </div>
        <div className="daily-gate-text">
          <h3>
            {blockedBy === null
              ? 'All games unlocked today!'
              : blockedBy === 'review'
              ? 'One more step: a quick review'
              : blockedBy === 'words'
              ? 'Nearly there!'
              : 'Today’s Quiz'}
          </h3>
          <p>
            {blockedBy === null
              ? 'Great work — come back tomorrow for a new quiz.'
              : blockedBy === 'review'
              ? `Quiz passed! Now ${reviewAsk} to open ${lockedCount === visibleGames.length ? 'every game' : `the other ${lockedCount} games`}.`
              : blockedBy === 'words'
              ? `Learn ${wordsShort} more word${wordsShort === 1 ? '' : 's'} to open the word games.`
              : learnedCount === 0
              ? 'Learn some words first, then take the quiz to open every game.'
              : `Spell today’s ${Math.min(learnedCount, learningFlow.getDailyGoal())} words to unlock ${lockedCount} more games.`}
          </p>
        </div>
        {blockedBy !== null && (
          <Button
            variant="primary"
            icon={blockedBy === 'review' ? '🧠' : blockedBy === 'quiz' ? '🏆' : '📖'}
            onClick={() => navigate(blockedBy === 'review' ? '/review' : blockedBy === 'quiz' ? '/daily-quiz' : '/learn')}
          >
            {blockedBy === 'review' ? 'Start Review' : blockedBy === 'quiz' ? 'Start Quiz' : 'Learn Words'}
          </Button>
        )}
      </div>

      {/* The week's words, all together — the daily quiz only checks a day. */}
      {weeklyCount > 0 && (
        <div className="weekly-quiz-strip">
          <span>
            {learningFlow.isWeeklyQuizPassed()
              ? `🏅 This week’s quiz is done — ${weeklyCount} words spelled.`
              : `🏅 Weekly Quiz: spell all ${weeklyCount} words you learned this week.`}
          </span>
          <Button variant="secondary" size="small" onClick={() => navigate('/weekly-quiz')}>
            {learningFlow.isWeeklyQuizPassed() ? 'Practise again' : 'Take it'}
          </Button>
        </div>
      )}

      {/* Pick the kind of play you're in the mood for. */}
      <label className="card"><input type="checkbox" checked={preferences.relaxed} onChange={e => setPreferences({ relaxed: e.target.checked })} /> Relaxed play — no countdown. Turn off for a timed challenge.</label>
      {lockedCount > 0 && <button className="comfort-button" onClick={() => setShowLocked(!showLocked)} aria-expanded={showLocked}>{showLocked ? 'Show playable games' : `More games to discover (${lockedCount})`}</button>}
      <div className="games-filters" role="tablist" aria-label="Game categories">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            role="tab"
            aria-selected={filter === f.id}
            className={`filter-chip ${filter === f.id ? 'active' : ''}`}
            onClick={() => setFilter(f.id)}
          >
            <span aria-hidden>{f.icon}</span> {f.label}
            {f.id === 'favorites' && favorites.length > 0 && (
              <span className="filter-count">{favorites.length}</span>
            )}
          </button>
        ))}
      </div>

      {(() => {
        const featured = games.find((g) => g.id === gameOfTheDayId)
        if (!featured || !featured.unlocked) return null
        const claimed = GameStats.hasClaimedDailyBonus()
        return (
          <section className="gotd" aria-label="Game of the day">
            <div className="gotd-icon" aria-hidden>{featured.icon}</div>
            <div className="gotd-text">
              <h2>⭐ Game of the Day</h2>
              <p>
                <strong>{featured.title}</strong> — {featured.description}
              </p>
              <p className="gotd-bonus">
                {claimed
                  ? 'Double stars claimed today — nice one! Come back tomorrow for a new game.'
                  : featured.unlocked
                  ? 'Play it today for DOUBLE stars!'
                  : `${lockedBecause(featured)}, then play it for double stars.`}
              </p>
            </div>
            <Button
              variant="primary"
              disabled={!featured.unlocked}
              onClick={() => openGame(featured.id)}
            >
              {featured.unlocked ? 'Play it!' : '🔒 Locked'}
            </Button>
          </section>
        )
      })()}

      <div className="games-grid" ref={gridRef}>
        {shownGames.map(game => {
          const best = bests[game.id] || 0
          const isFavorite = favorites.includes(game.id)
          return (
            <div
              key={game.id}
              className={`game-card ${game.unlocked ? '' : 'locked'}`}
              style={{ '--card-color': game.color } as React.CSSProperties}
            >
              <div className="game-card-header">
                <div className="game-icon">{game.icon}</div>
                <div className="game-meta">
                  {game.isNew && !seen.includes(game.id) && <span className="new-badge">NEW</span>}
                  {game.id === gameOfTheDayId && <span className="gotd-badge">⭐ 2× TODAY</span>}
                  {!game.isNew && !seen.includes(game.id) && game.unlocked && (
                    <span className="untried-badge">NOT TRIED YET</span>
                  )}
                  {(() => {
                    const medal = medalFor(plays[game.id] ?? 0)
                    return medal ? (
                      <span className={`medal-badge ${medal}`} aria-label={`${medal} medal`} title={`${medal} medal`}>
                        {MEDAL_ICON[medal]}
                      </span>
                    ) : null
                  })()}
                  <span className="game-duration">{preferences.relaxed && /\d+s/.test(game.duration) ? 'Your pace' : game.duration}</span>
                  {!game.unlocked && <span className="lock-icon">🔒</span>}
                  <button
                    className={`fav-btn ${isFavorite ? 'on' : ''}`}
                    onClick={() => toggleFavorite(game.id)}
                    aria-label={isFavorite ? `Remove ${game.title} from favorites` : `Add ${game.title} to favorites`}
                    aria-pressed={isFavorite}
                    title="Favorite"
                  >
                    {isFavorite ? '⭐' : '☆'}
                  </button>
                </div>
              </div>

              <div className="game-card-content">
                <h3>{game.title}</h3>
                <p>{game.description}</p>
                {best > 0 && <p className="game-best">🏆 Your best: <strong>{best}</strong></p>}
              </div>

              <div className="game-card-footer">
                <Button
                  onClick={() => game.unlocked && openGame(game.id)}
                  variant={game.unlocked ? 'primary' : 'secondary'}
                  disabled={!game.unlocked}
                  fullWidth
                >
                  {game.unlocked ? (best > 0 ? 'Beat your best!' : 'Play Now') : 'Locked'}
                </Button>

                {!game.unlocked && <p className="unlock-requirement">{lockedBecause(game)}</p>}
              </div>
            </div>
          )
        })}

        {shownGames.length === 0 && (
          <p className="games-empty">
            {filter === 'favorites'
              ? 'No favorites yet — tap the ☆ on a game to pin it here!'
              : 'Your games will appear here as you learn. Tap Learn Words above to meet a short set first.'}
          </p>
        )}
      </div>

      <div className="games-info">
        <div className="info-card">
          <div className="info-icon">⭐</div>
          <div className="info-content">
            <h3>Earn Stars</h3>
            <p>Play games to earn Heavenly Stars for rewards!</p>
          </div>
        </div>

        <div className="info-card">
          <div className="info-icon">🏆</div>
          <div className="info-content">
            <h3>Beat Your Best</h3>
            <p>Every game remembers your top score. Can you beat it?</p>
          </div>
        </div>

        <div className="info-card">
          <div className="info-icon">📚</div>
          <div className="info-content">
            <h3>Learn &amp; Play</h3>
            <p>Games help reinforce spelling skills in a fun way!</p>
          </div>
        </div>
      </div>

      {/* Real progress, counted from the games actually finished today. */}
      <div className="todays-challenge">
        <h2>🏆 Today&apos;s Game Challenge</h2>
        <div className="challenge-card">
          <div className="challenge-icon">{challengeDone ? '🎉' : '🎯'}</div>
          <div className="challenge-content">
            <h3>Play {DAILY_CHALLENGE_TARGET} different games</h3>
            <p>
              {challenge.claimed
                ? 'Reward claimed — brilliant playing today!'
                : challengeDone
                  ? `You did it! Claim your ${DAILY_CHALLENGE_REWARD} bonus stars.`
                  : `Finish ${DAILY_CHALLENGE_TARGET - challengeProgress} more to earn ${DAILY_CHALLENGE_REWARD} bonus stars!`}
            </p>
            <div className="challenge-progress">
              <div className="progress-bar">
                <div
                  className="progress-fill"
                  style={{ width: `${(challengeProgress / DAILY_CHALLENGE_TARGET) * 100}%` }}
                />
              </div>
              <span className="progress-text">{challengeProgress}/{DAILY_CHALLENGE_TARGET} games</span>
            </div>
          </div>
          <Button
            variant="success"
            icon={challengeDone && !challenge.claimed ? '⭐' : '🎮'}
            // Never launches a game directly — some are still behind today's
            // quiz, so we point at the grid and let the cards do the gating.
            onClick={() =>
              challengeDone && !challenge.claimed
                ? claimChallenge()
                : gridRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }
            disabled={challenge.claimed}
          >
            {challenge.claimed ? 'Claimed' : challengeDone ? 'Claim stars' : 'Pick a game'}
          </Button>
        </div>
      </div>

      {nextUp && !celebration && (
        <section className="nextup-game pop-in">
          <span className="nextup-game-icon" aria-hidden>{nextUp.icon}</span>
          <div className="nextup-game-text">
            <strong>Next up: try {nextUp.title}!</strong>
            <span>You haven’t played this one yet.</span>
          </div>
          <Button variant="secondary" size="small" onClick={() => { setNextUp(null); openGame(nextUp.id) }}>
            Let’s go
          </Button>
          <button className="nextup-game-close" onClick={() => setNextUp(null)} aria-label="No thanks">✕</button>
        </section>
      )}

      <Celebration data={celebration} onClose={() => setCelebration(null)} onDone={() => navigate('/')} closeLabel="Choose another game" />
    </div>
  )
}

export default GameCenter
