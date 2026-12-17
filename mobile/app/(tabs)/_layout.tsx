import React from 'react';
import { Tabs } from 'expo-router';
import { BarChart3, BookOpen, Compass, Home, Settings } from 'lucide-react-native';
import { t } from '../../src/core/i18n';
import { useMobileApp } from '../../src/state/AppContext';

export default function TabsLayout() {
  const { palette, settings } = useMobileApp();
  const lang = settings.interfaceLanguage;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: palette.isDark ? '#0B1224' : '#FFFFFF',
          borderTopColor: palette.border,
          height: 64,
          paddingBottom: 8,
        },
        tabBarActiveTintColor: palette.accentCyan,
        tabBarInactiveTintColor: palette.textMuted,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t(lang, 'navHome'),
          tabBarIcon: ({ color, size }) => <Home color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="learn"
        options={{
          title: t(lang, 'navLearn'),
          tabBarIcon: ({ color, size }) => <BookOpen color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="review"
        options={{
          title: t(lang, 'navReview'),
          tabBarIcon: ({ color, size }) => <Compass color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="statistics"
        options={{
          title: t(lang, 'navStats'),
          tabBarIcon: ({ color, size }) => <BarChart3 color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: t(lang, 'navSettings'),
          tabBarIcon: ({ color, size }) => <Settings color={color} size={size} />,
        }}
      />
    </Tabs>
  );
}
