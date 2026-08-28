import crypto from 'crypto';

export interface ChunkResult {
  content: string;
  startChar: number;
  endChar: number;
  chunkIndex: number;
}

export function chunkDocument(
  content: string,
  maxChunkSize: number = 1200,
  overlap: number = 200
): ChunkResult[] {
  const chunks: ChunkResult[] = [];
  
  // Clean content
  const cleanedContent = content
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  
  // Try to split by paragraphs first
  const paragraphs = cleanedContent.split(/\n\n+/);
  
  let currentChunk = '';
  let startChar = 0;
  let chunkIndex = 0;
  
  for (const paragraph of paragraphs) {
    const trimmedParagraph = paragraph.trim();
    if (!trimmedParagraph) continue;
    
    // If adding this paragraph exceeds max size, save current chunk
    if (currentChunk.length + trimmedParagraph.length + 2 > maxChunkSize) {
      if (currentChunk) {
        chunks.push({
          content: currentChunk.trim(),
          startChar,
          endChar: startChar + currentChunk.length,
          chunkIndex,
        });
        chunkIndex++;
        
        // Keep overlap
        const overlapText = currentChunk.slice(-overlap);
        startChar = startChar + currentChunk.length - overlapText.length;
        currentChunk = overlapText + '\n\n' + trimmedParagraph;
      } else {
        // Single paragraph exceeds max size - split by sentences
        const sentences = trimmedParagraph.match(/[^.!?]+[.!?]+/g) || [trimmedParagraph];
        for (const sentence of sentences) {
          if (currentChunk.length + sentence.length > maxChunkSize) {
            if (currentChunk) {
              chunks.push({
                content: currentChunk.trim(),
                startChar,
                endChar: startChar + currentChunk.length,
                chunkIndex,
              });
              chunkIndex++;
              startChar += currentChunk.length;
              currentChunk = '';
            }
          }
          currentChunk += (currentChunk ? ' ' : '') + sentence.trim();
        }
        continue;
      }
    } else {
      currentChunk += (currentChunk ? '\n\n' : '') + trimmedParagraph;
    }
  }
  
  // Add remaining chunk
  if (currentChunk.trim()) {
    chunks.push({
      content: currentChunk.trim(),
      startChar,
      endChar: startChar + currentChunk.length,
      chunkIndex,
    });
  }
  
  return chunks;
}

export function generateChecksum(content: string): string {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[^\w\s\u0900-\u097F]/g, '') // Keep Hindi characters
    .trim();
}

export function extractKeywords(text: string, maxKeywords: number = 10): string[] {
  const normalized = normalizeText(text);
  const words = normalized.split(/\s+/);
  
  // Common stop words to filter out
  const stopWords = new Set([
    'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
    'of', 'with', 'by', 'from', 'is', 'are', 'was', 'were', 'be', 'been',
    'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would',
    'could', 'should', 'may', 'might', 'must', 'shall', 'can', 'need',
    'this', 'that', 'these', 'those', 'it', 'its', 'they', 'them', 'their',
    'we', 'us', 'our', 'you', 'your', 'he', 'she', 'him', 'her', 'his',
    'ka', 'ki', 'ke', 'me', 'ko', 'se', 'ne', 'hai', 'hain', 'tha', 'the',
    'aur', 'ya', 'na', 'lekin', 'toh', 'matlab', 'jo', 'kaun', 'kya'
  ]);
  
  const wordFreq = new Map<string, number>();
  
  for (const word of words) {
    if (word.length > 2 && !stopWords.has(word)) {
      wordFreq.set(word, (wordFreq.get(word) || 0) + 1);
    }
  }
  
  // Sort by frequency and return top keywords
  return Array.from(wordFreq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxKeywords)
    .map(([word]) => word);
}
