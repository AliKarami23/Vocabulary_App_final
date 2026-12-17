import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import { Volume2, Star, RotateCw, SkipForward, Sparkles, Zap, RefreshCw } from 'lucide-react-native';
import { formatIntervalLabel, scheduleNextReview } from '../core/fsrs';
import { formatPos, t } from '../core/i18n';
import type { AppSettings, ReviewGrade, VocabularyEntry } from '../core/types';
import { speakMobileWord } from '../services/mobileServices';
import type { ThemePalette } from '../theme/designSystem';

interface Flashcard3DProps {
  words: VocabularyEntry[];
  settings: AppSettings;
  palette: ThemePalette;
  onGrade: (word: VocabularyEntry, grade: ReviewGrade, responseMs: number) => void;
  onToggleFavorite: (wordId: string) => void;
  onOpenDetail: (wordId: string) => void;
  onFinish: () => void;
}

export function Flashcard3D({
  words,
  settings,
  palette,
  onGrade,
  onToggleFavorite,
  onOpenDetail,
  onFinish,
}: Flashcard3DProps) {
  const lang = settings.interfaceLanguage;
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [startMs, setStartMs] = useState(() => Date.now());
  const spin = useSharedValue(0);

  const word = words[index];

  const frontAnimatedStyle = useAnimatedStyle(() => {
    const rotateY = interpolate(spin.value, [0, 1], [0, 180]);
    return {
      transform: [{ perspective: 1200 }, { rotateY: `${rotateY}deg` }],
      backfaceVisibility: 'hidden',
    };
  });

  const backAnimatedStyle = useAnimatedStyle(() => {
    const rotateY = interpolate(spin.value, [0, 1], [180, 360]);
    return {
      transform: [{ perspective: 1200 }, { rotateY: `${rotateY}deg` }],
      backfaceVisibility: 'hidden',
    };
  });

  if (!word) {
    return (
      <View style={[styles.emptyCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.emptyTitle, { color: palette.textPrimary }]}>{t(lang, 'sessionComplete')}</Text>
        <TouchableOpacity onPress={onFinish} style={[styles.doneBtn, { backgroundColor: palette.accentIndigo }]}>
          <Text style={styles.doneBtnText}>{lang === 'fa' ? 'بازگشت' : 'Done'}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const flipCard = () => {
    const next = flipped ? 0 : 1;
    setFlipped(!flipped);
    spin.value = withTiming(next, { duration: settings.flashcard3DEnabled ? 480 : 120 });
    if (settings.hapticFeedbackEnabled) {
      Haptics.selectionAsync().catch(() => {});
    }
  };

  const advance = (delta: number) => {
    const nextIdx = index + delta;
    if (nextIdx >= words.length) {
      onFinish();
      return;
    }
    if (nextIdx < 0) return;
    setFlipped(false);
    spin.value = 0;
    setIndex(nextIdx);
    setStartMs(Date.now());
  };

  const swipeGesture = Gesture.Pan()
    .runOnJS(true)
    .onEnd((e) => {
      if (e.translationX < -70) advance(1);
      else if (e.translationX > 70) advance(-1);
    });

  const handleGrade = (grade: ReviewGrade) => {
    if (settings.hapticFeedbackEnabled) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    }
    onGrade(word, grade, Math.max(500, Date.now() - startMs));
    advance(1);
  };

  const pAgain = scheduleNextReview(word, 'again').repetitionInterval;
  const pHard = scheduleNextReview(word, 'hard').repetitionInterval;
  const pEasy = scheduleNextReview(word, 'easy').repetitionInterval;

  return (
    <View style={styles.wrapper}>
      <Text style={[styles.progressLabel, { color: palette.textSecondary }]}>
        {t(lang, 'cardProgress')} {index + 1} / {words.length}
      </Text>

      <GestureDetector gesture={swipeGesture}>
        <Pressable onPress={flipCard} style={styles.cardStage}>
          <Animated.View
            pointerEvents={flipped ? 'none' : 'auto'}
            style={[
              styles.cardFace,
              { backgroundColor: palette.surfaceElevated, borderColor: palette.borderElevated },
              frontAnimatedStyle,
            ]}
          >
            <View style={styles.topRow}>
              <Text style={{ color: palette.textMuted, fontSize: 12 }}>
                {formatPos(word.partOfSpeech, lang)}
              </Text>
              <TouchableOpacity onPress={() => onOpenDetail(word.id)}>
                <Text style={{ color: palette.accentCyan, fontSize: 12, fontWeight: '600' }}>
                  {lang === 'fa' ? 'جزئیات' : 'Details'}
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.centerContent}>
              <Text style={[styles.englishTitle, { color: palette.textPrimary }]}>
                {settings.learningDirection === 'en_to_fa' ? word.englishWord : word.persianMeaning}
              </Text>
              <Text style={[styles.ipaText, { color: palette.textSecondary }]}>
                {word.ipaPronunciation}
              </Text>

              <View style={styles.audioRow}>
                <TouchableOpacity
                  onPress={() => speakMobileWord(word.englishWord, 'us', settings.speechRate)}
                  style={[styles.accentChip, { borderColor: palette.border }]}
                >
                  <Text style={{ color: palette.textPrimary, fontSize: 12, fontWeight: '600' }}>
                    {lang === 'fa' ? '🇺🇸 تلفظ آمریکایی' : '🇺🇸 American'}
                  </Text>
                  <Volume2 size={14} color={palette.accentCyan} />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => speakMobileWord(word.englishWord, 'us', Math.max(0.65, settings.speechRate * 0.75))}
                  style={[styles.accentChip, { borderColor: palette.border }]}
                >
                  <Text style={{ color: palette.textSecondary, fontSize: 12, fontWeight: '600' }}>0.75x</Text>
                  <Volume2 size={13} color={palette.textMuted} />
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.bottomCue}>
              <RotateCw size={14} color={palette.textMuted} />
              <Text style={{ color: palette.textMuted, fontSize: 12 }}>{t(lang, 'tapToReveal')}</Text>
            </View>
          </Animated.View>

          <Animated.View
            pointerEvents={flipped ? 'auto' : 'none'}
            style={[
              styles.cardFace,
              styles.cardBack,
              { backgroundColor: palette.surfaceElevated, borderColor: palette.borderElevated },
              backAnimatedStyle,
            ]}
          >
            <View style={styles.topRow}>
              <Text style={[styles.backWord, { color: palette.textPrimary }]}>{word.englishWord}</Text>
              <TouchableOpacity onPress={() => speakMobileWord(word.englishWord, 'us', settings.speechRate)}>
                <Volume2 size={18} color={palette.accentCyan} />
              </TouchableOpacity>
            </View>

            <Text style={[styles.persianTitle, { color: palette.textPrimary }]}>
              {word.persianMeaning}
            </Text>

            {word.examples[0] && (
              <View style={styles.exampleBox}>
                <Text style={{ color: palette.textSecondary, fontSize: 14 }}>{word.examples[0].en}</Text>
                <Text style={{ color: palette.textMuted, fontSize: 13, marginTop: 4 }}>{word.examples[0].fa}</Text>
              </View>
            )}

            {word.synonyms.length > 0 && (
              <Text style={{ color: palette.textMuted, fontSize: 12 }}>
                {t(lang, 'synonyms')}: {word.synonyms.join(', ')}
              </Text>
            )}
          </Animated.View>
        </Pressable>
      </GestureDetector>

      {!flipped ? (
        <View style={styles.actionsRow}>
          <TouchableOpacity
            onPress={() => advance(1)}
            style={[styles.secondaryBtn, { backgroundColor: palette.surface, borderColor: palette.border }]}
          >
            <SkipForward size={16} color={palette.textPrimary} />
            <Text style={{ color: palette.textPrimary, fontWeight: '600' }}>{t(lang, 'skip')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => onToggleFavorite(word.id)}
            style={[styles.iconBtn, { backgroundColor: palette.surface, borderColor: palette.border }]}
          >
            <Star size={18} color={word.isFavorite ? palette.accentAmber : palette.textMuted} />
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.gradeRow}>
          <TouchableOpacity onPress={() => handleGrade('again')} style={[styles.gradeBtn, { backgroundColor: palette.accentRose }]}>
            <RefreshCw size={15} color="#fff" />
            <Text style={styles.gradeTitle}>{t(lang, 'again')}</Text>
            <Text style={styles.gradeSub}>{formatIntervalLabel(pAgain, lang)}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => handleGrade('hard')} style={[styles.gradeBtn, { backgroundColor: palette.accentAmber }]}>
            <Zap size={15} color="#0F172A" />
            <Text style={[styles.gradeTitle, { color: '#0F172A' }]}>{t(lang, 'hard')}</Text>
            <Text style={[styles.gradeSub, { color: '#0F172A' }]}>{formatIntervalLabel(pHard, lang)}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => handleGrade('easy')} style={[styles.gradeBtn, { backgroundColor: palette.accentEmerald }]}>
            <Sparkles size={15} color="#0F172A" />
            <Text style={[styles.gradeTitle, { color: '#0F172A' }]}>{t(lang, 'easy')}</Text>
            <Text style={[styles.gradeSub, { color: '#0F172A' }]}>{formatIntervalLabel(pEasy, lang)}</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: 14 },
  progressLabel: { textAlign: 'center', fontSize: 13, fontWeight: '600' },
  cardStage: { height: 400, position: 'relative' },
  cardFace: {
    position: 'absolute',
    inset: 0,
    borderRadius: 24,
    borderWidth: 1,
    padding: 22,
    justifyContent: 'space-between',
  },
  cardBack: { justifyContent: 'flex-start', gap: 16 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  centerContent: { alignItems: 'center', gap: 12 },
  englishTitle: { fontSize: 32, fontWeight: '800', textAlign: 'center' },
  ipaText: { fontSize: 14 },
  audioRow: { flexDirection: 'row', gap: 10, marginTop: 8 },
  accentChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  bottomCue: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 },
  backWord: { fontSize: 24, fontWeight: '800' },
  persianTitle: { fontSize: 22, fontWeight: '700', writingDirection: 'rtl' },
  exampleBox: { paddingTop: 12, borderTopWidth: 1, borderTopColor: 'rgba(148,163,184,0.2)' },
  actionsRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  iconBtn: {
    width: 48,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gradeRow: { flexDirection: 'row', gap: 10 },
  gradeBtn: {
    flex: 1,
    borderRadius: 16,
    paddingVertical: 12,
    alignItems: 'center',
    gap: 2,
  },
  gradeTitle: { color: '#fff', fontWeight: '700', fontSize: 13 },
  gradeSub: { color: 'rgba(255,255,255,0.88)', fontSize: 11 },
  emptyCard: { borderRadius: 24, borderWidth: 1, padding: 28, alignItems: 'center', gap: 16 },
  emptyTitle: { fontSize: 20, fontWeight: '700' },
  doneBtn: { paddingHorizontal: 28, paddingVertical: 12, borderRadius: 14 },
  doneBtnText: { color: '#fff', fontWeight: '700' },
});
