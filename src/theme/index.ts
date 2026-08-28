import { Platform } from 'react-native';
export const colors = { ink: '#182220', muted: '#6D7B76', paper: '#F7F8F4', white: '#FFFFFF', line: '#E4E9E3', sage: '#DCE9D8', forest: '#295B4D', coral: '#E7795A', gold: '#C69B4B', error: '#B94A48' };
export const shadow = Platform.select({ ios: { shadowColor: '#16352B', shadowOpacity: 0.08, shadowRadius: 18, shadowOffset: { width: 0, height: 8 } }, android: { elevation: 4 }, default: {} });
export const spacing = { xs: 6, sm: 10, md: 16, lg: 24, xl: 32, xxl: 48 };