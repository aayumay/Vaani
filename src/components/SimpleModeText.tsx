/**
 * SimpleModeText — Phase 8: Simple Mode
 * 
 * Provides simplified text presentation for users who need
 * fewer technical terms and simpler language.
 */

import React, { useMemo } from 'react';
import { Text, StyleSheet, TextStyle } from 'react-native';
import { userPreferences } from '../services/accessibility/AccessibilityService';

// ─── Types ─────────────────────────────────────────────────────────────────

interface SimpleModeTextProps {
  children: string;
  style?: TextStyle;
  emphasis?: 'normal' | 'positive' | 'warning' | 'action';
  size?: 'small' | 'medium' | 'large';
}

// ─── Text Simplifications ────────────────────────────────────────────────────

const SIMPLIFICATIONS: Record<string, string> = {
  // Eligibility
  'eligibility criteria': 'what you need',
  'eligibility': 'eligible',
  'not eligible': 'not available for you',
  'matched criteria': 'requirements met',
  'failed criteria': 'requirements not met',
  'missing information': 'needed information',
  
  // Documents
  'mandatory document': 'required document',
  'upload': 'add',
  'uploaded': 'added',
  'uploaded successfully': 'added',
  'processing': 'working on it',
  'processing your document': 'checking your document',
  
  // Schemes
  'government scheme': 'government benefit',
  'welfare scheme': 'government help',
  'scholarship': 'education help',
  'application': 'form',
  'apply': 'submit',
  'application deadline': 'last date to apply',
  
  // Status
  'verification': 'checking',
  'verified': 'checked',
  'pending': 'waiting',
  'active': 'available',
  'inactive': 'not available right now',
  
  // Technical
  'RAG': '',
  'AI': '',
  'confidence': '',
  'percentage': 'percent',
  'criteria satisfied': 'requirements complete',
  
  // Actions
  'Tap to speak': 'Tap the microphone and speak',
  'Listening...': 'I\'m listening',
  'Understanding...': 'Let me understand',
  'Speaking...': 'I\'m speaking',
  'Try again': 'Please try again',
  'Dismiss': 'Close',
  
  // Numbers
  '1/5': '1 out of 5',
  '2/5': '2 out of 5',
  '3/5': '3 out of 5',
  '4/5': '4 out of 5',
  '5/5': 'All 5',
};

// ─── Component ───────────────────────────────────────────────────────────────

export function SimpleModeText({ 
  children, 
  style,
  emphasis = 'normal',
  size = 'medium',
}: SimpleModeTextProps) {
  const prefs = userPreferences.getPreferences();
  const simpleMode = prefs.simpleMode;

  // Apply simplifications
  const simplifiedText = useMemo(() => {
    if (!simpleMode) return children;
    
    let text = children;
    
    // Apply each simplification
    for (const [from, to] of Object.entries(SIMPLIFICATIONS)) {
      // Case-insensitive replacement
      const regex = new RegExp(from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
      text = text.replace(regex, to);
    }
    
    // Clean up double spaces
    text = text.replace(/\s+/g, ' ').trim();
    
    return text;
  }, [children, simpleMode]);

  // Determine style based on mode and emphasis
  const textStyle = useMemo(() => {
    const baseStyle: TextStyle[] = [styles.base];
    
    // Size
    if (size === 'small') baseStyle.push(styles.small);
    if (size === 'large') baseStyle.push(styles.large);
    
    // Emphasis
    if (emphasis === 'positive') baseStyle.push(styles.positive);
    if (emphasis === 'warning') baseStyle.push(styles.warning);
    if (emphasis === 'action') baseStyle.push(styles.action);
    
    // Simple mode styles
    if (simpleMode) {
      baseStyle.push(styles.simpleMode);
    }
    
    // Apply custom style
    if (style) {
      baseStyle.push(style);
    }
    
    return StyleSheet.flatten(baseStyle);
  }, [simpleMode, emphasis, size, style]);

  return (
    <Text style={textStyle} accessibilityRole="text">
      {simplifiedText}
    </Text>
  );
}

// ─── Helper function for external use ───────────────────────────────────────

export function simplifyText(text: string, simpleMode?: boolean): string {
  const prefs = userPreferences.getPreferences();
  const enabled = simpleMode ?? prefs.simpleMode;
  
  if (!enabled) return text;
  
  let result = text;
  for (const [from, to] of Object.entries(SIMPLIFICATIONS)) {
    const regex = new RegExp(from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    result = result.replace(regex, to);
  }
  
  return result.replace(/\s+/g, ' ').trim();
}

// ─── Styles ─────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  base: {
    fontSize: 16,
    lineHeight: 24,
    color: '#1F2937',
  },
  small: {
    fontSize: 14,
    lineHeight: 20,
  },
  large: {
    fontSize: 18,
    lineHeight: 28,
  },
  simpleMode: {
    fontSize: 18,
    lineHeight: 28,
    fontWeight: '400',
  },
  positive: {
    color: '#16A34A',
    fontWeight: '600',
  },
  warning: {
    color: '#D97706',
    fontWeight: '500',
  },
  action: {
    color: '#2563EB',
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
});

export default SimpleModeText;
