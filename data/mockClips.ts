export interface Clip {
  id: string;
  title: string;
  startTime: string;
  endTime: string;
  duration: string;
  thumbnail: string;
  aspectRatio: '16:9' | '9:16' | '1:1';
  createdAt: string;
  availableAspectRatios?: ('16:9' | '9:16' | '1:1')[]; // All available sizes for this clip
  tags?: string[];
  actorsInScene?: string[]; // Actors/people who appear in this specific clip/scene
  description?: string;
  season?: number; // For TV series clips
  episode?: number; // For TV series clips
  episodeTitle?: string; // Optional episode title
}

// Helper function to get clips for a movie (mock data only for now)
export async function getClipsForMovie(movieId: string): Promise<Clip[]> {
  // Use only mock data (AWS disabled)
  const mockClips = mockClipsByMovie[movieId] || [];
  return mockClips;
}

// Helper function to get a clip by ID from mock data
export async function getClipById(clipId: string): Promise<{ clip: Clip; movieId: string } | null> {
  // Search through all movies in mock data
  for (const [movieId, clips] of Object.entries(mockClipsByMovie)) {
    const clip = clips.find(c => c.id === clipId);
    if (clip) {
      return { clip, movieId };
    }
  }
  return null;
}

// Mock clips by movie
export const mockClipsByMovie: Record<string, Clip[]> = {
  '1': [
    {
      id: '1-1',
      title: 'Red Pill or Blue Pill',
      startTime: '00:10:30',
      endTime: '00:12:45',
      duration: '2m 15s',
      thumbnail: '/api/placeholder/300/169',
      aspectRatio: '16:9',
      availableAspectRatios: ['16:9'],
      tags: ['Iconic', 'Philosophy', 'Choice'],
      description: 'Morpheus offers Neo the choice between the red pill and blue pill. This iconic scene introduces the central theme of the film: the choice between accepting a comfortable lie or embracing a difficult truth. The dialogue explores the nature of reality and free will.',
      actorsInScene: ['Keanu Reeves', 'Laurence Fishburne'],
      createdAt: '2024-01-15T10:00:00Z'
    },
    {
      id: '1-2',
      title: 'Bullet Time',
      startTime: '00:45:20',
      endTime: '00:46:10',
      duration: '50s',
      thumbnail: '/api/placeholder/300/169',
      aspectRatio: '16:9',
      availableAspectRatios: ['16:9', '9:16', '1:1'],
      tags: ['Action', 'Iconic', 'Special Effects'],
      description: 'Neo dodges bullets in slow motion, demonstrating his growing abilities within the Matrix. This revolutionary visual effect became one of the most memorable moments in cinema history, showcasing the film\'s innovative approach to action sequences.',
      actorsInScene: ['Keanu Reeves', 'Hugo Weaving'],
      createdAt: '2024-01-15T10:05:00Z'
    },
    {
      id: '1-3',
      title: 'Dojo Training',
      startTime: '00:35:10',
      endTime: '00:40:25',
      duration: '5m 15s',
      thumbnail: '/api/placeholder/300/169',
      aspectRatio: '16:9',
      availableAspectRatios: ['16:9'],
      tags: ['Training', 'Philosophy', 'Martial Arts'],
      description: 'Neo trains with Morpheus in the dojo, learning that there is no spoon. This scene beautifully combines action with philosophy, as Morpheus teaches Neo to free his mind and realize that the rules of the Matrix don\'t apply to him.',
      actorsInScene: ['Keanu Reeves', 'Laurence Fishburne'],
      createdAt: '2024-01-15T10:10:00Z'
    },
    {
      id: '1-4',
      title: 'Lobby Shootout',
      startTime: '01:25:30',
      endTime: '01:32:15',
      duration: '6m 45s',
      thumbnail: '/api/placeholder/300/169',
      aspectRatio: '16:9',
      availableAspectRatios: ['16:9'],
      tags: ['Action', 'Gunfight', 'Iconic'],
      description: 'The spectacular lobby shootout where Neo and Trinity take on dozens of agents. This sequence is a masterclass in action choreography, combining gunplay, martial arts, and the film\'s signature visual style. The scene builds tension as the heroes fight their way to save Morpheus.',
      actorsInScene: ['Keanu Reeves', 'Carrie-Anne Moss'],
      createdAt: '2024-01-15T10:15:00Z'
    }
  ],
  '2': [
    {
      id: '2-1',
      title: 'Dream Within a Dream',
      startTime: '00:30:15',
      endTime: '00:32:30',
      duration: '2m 15s',
      thumbnail: '/api/placeholder/300/169',
      aspectRatio: '16:9',
      availableAspectRatios: ['16:9'],
      tags: ['Mind-Bending', 'Philosophy'],
      description: 'Cobb explains the concept of dreams within dreams to Ariadne. This scene introduces the complex rules of the dream world and sets up the multi-layered narrative structure. The visual representation of the dream levels helps audiences understand the film\'s intricate plot.',
      actorsInScene: ['Leonardo DiCaprio', 'Ellen Page'],
      createdAt: '2024-01-16T11:00:00Z'
    },
    {
      id: '2-2',
      title: 'Paris Folding',
      startTime: '00:42:20',
      endTime: '00:45:10',
      duration: '2m 50s',
      thumbnail: '/api/placeholder/300/169',
      aspectRatio: '16:9',
      availableAspectRatios: ['16:9'],
      tags: ['Visual Effects', 'Mind-Bending', 'Iconic'],
      description: 'Ariadne learns to manipulate the dream world by folding Paris in half. This visually stunning sequence demonstrates the limitless possibilities within dreams and showcases the film\'s groundbreaking visual effects. It\'s a moment of wonder that captures the imagination.',
      actorsInScene: ['Ellen Page', 'Leonardo DiCaprio'],
      createdAt: '2024-01-16T11:05:00Z'
    },
    {
      id: '2-3',
      title: 'Zero Gravity Fight',
      startTime: '01:15:45',
      endTime: '01:22:30',
      duration: '6m 45s',
      thumbnail: '/api/placeholder/300/169',
      aspectRatio: '16:9',
      availableAspectRatios: ['16:9'],
      tags: ['Action', 'Zero Gravity', 'Complex'],
      description: 'The zero-gravity fight scene in the hotel hallway. As the van falls in the first dream level, gravity is affected in the second level, creating a rotating hallway where Arthur must fight projections. This sequence is a technical marvel, combining practical effects with precise choreography.',
      actorsInScene: ['Joseph Gordon-Levitt'],
      createdAt: '2024-01-16T11:10:00Z'
    },
    {
      id: '2-4',
      title: 'Spinning Top Ending',
      startTime: '02:25:00',
      endTime: '02:28:00',
      duration: '3m',
      thumbnail: '/api/placeholder/300/169',
      aspectRatio: '16:9',
      availableAspectRatios: ['16:9'],
      tags: ['Ending', 'Ambiguous', 'Iconic'],
      description: 'The ambiguous ending with the spinning top. Cobb returns to his children, but the film cuts before we see if the top falls, leaving audiences to debate whether he\'s still in a dream or finally awake. This open-ended conclusion has sparked countless discussions and interpretations.',
      actorsInScene: ['Leonardo DiCaprio'],
      createdAt: '2024-01-16T11:15:00Z'
    }
  ],
  '3': [
    {
      id: '3-1',
      title: 'Why So Serious?',
      startTime: '00:15:45',
      endTime: '00:17:20',
      duration: '1m 35s',
      thumbnail: '/api/placeholder/300/169',
      aspectRatio: '16:9',
      availableAspectRatios: ['16:9'],
      tags: ['Joker', 'Iconic', 'Introduction'],
      description: 'The Joker\'s first appearance and "Why so serious?" line.',
      actorsInScene: ['Heath Ledger'],
      createdAt: '2024-01-17T09:00:00Z'
    },
    {
      id: '3-2',
      title: 'Interrogation Scene',
      startTime: '01:45:30',
      endTime: '01:52:15',
      duration: '6m 45s',
      thumbnail: '/api/placeholder/300/169',
      aspectRatio: '16:9',
      availableAspectRatios: ['16:9'],
      tags: ['Intense', 'Batman', 'Joker', 'Interrogation'],
      description: 'Batman interrogates the Joker in the police station.',
      actorsInScene: ['Christian Bale', 'Heath Ledger'],
      createdAt: '2024-01-17T09:15:00Z'
    }
  ],
  '4': [
    {
      id: '4-1',
      title: 'The Launch',
      startTime: '00:45:20',
      endTime: '00:48:30',
      duration: '3m 10s',
      thumbnail: '/api/placeholder/300/169',
      aspectRatio: '16:9',
      availableAspectRatios: ['16:9'],
      tags: ['Space', 'Launch', 'Emotional', 'Farewell'],
      description: 'Cooper says goodbye to Murph as the Endurance launches into space. A powerful emotional moment as he leaves his daughter behind, not knowing if he will ever return. The scene captures the weight of the mission and the personal sacrifice required.',
      actorsInScene: ['Matthew McConaughey', 'Jessica Chastain'],
      createdAt: '2024-01-18T10:00:00Z'
    },
    {
      id: '4-2',
      title: 'Docking Sequence',
      startTime: '01:32:15',
      endTime: '01:37:45',
      duration: '5m 30s',
      thumbnail: '/api/placeholder/300/169',
      aspectRatio: '16:9',
      availableAspectRatios: ['16:9', '9:16', '1:1'],
      tags: ['Action', 'Tension', 'Space', 'Technical'],
      description: 'The intense docking sequence where Cooper must manually dock the Endurance with the spinning station. One of the most thrilling and technically impressive scenes in the film, showcasing the precision and danger of space travel. The music builds to a crescendo as Cooper attempts the impossible maneuver.',
      actorsInScene: ['Matthew McConaughey', 'Anne Hathaway'],
      createdAt: '2024-01-18T10:15:00Z'
    },
    {
      id: '4-3',
      title: 'Water Planet',
      startTime: '01:48:00',
      endTime: '01:55:20',
      duration: '7m 20s',
      thumbnail: '/api/placeholder/300/169',
      aspectRatio: '16:9',
      availableAspectRatios: ['16:9', '9:16'],
      tags: ['Planet', 'Danger', 'Time Dilation', 'Tragic'],
      description: 'The crew lands on Miller\'s planet, where massive waves threaten their mission. This scene demonstrates the concept of time dilation, where hours on the planet equal years on Earth. The crew must race against time and nature itself, leading to a tragic loss.',
      actorsInScene: ['Matthew McConaughey', 'Anne Hathaway', 'Wes Bentley'],
      createdAt: '2024-01-18T10:30:00Z'
    },
    {
      id: '4-4',
      title: 'Tesseract Scene',
      startTime: '02:15:30',
      endTime: '02:28:00',
      duration: '12m 30s',
      thumbnail: '/api/placeholder/300/169',
      aspectRatio: '16:9',
      availableAspectRatios: ['16:9'],
      tags: ['Mind-Bending', 'Time', 'Love', 'Resolution'],
      description: 'Cooper enters the tesseract, a five-dimensional space where he can see and interact with different moments in time. He realizes that "they" are future humans, and he must communicate with Murph across time using gravity. This climactic scene ties together the themes of love, time, and human connection that run throughout the film.',
      actorsInScene: ['Matthew McConaughey', 'Jessica Chastain'],
      createdAt: '2024-01-18T10:45:00Z'
    },
    {
      id: '4-5',
      title: 'Reunion with Murph',
      startTime: '02:38:15',
      endTime: '02:42:30',
      duration: '4m 15s',
      thumbnail: '/api/placeholder/300/169',
      aspectRatio: '16:9',
      availableAspectRatios: ['16:9'],
      tags: ['Emotional', 'Reunion', 'Time', 'Family'],
      description: 'Cooper finally reunites with Murph, but she is now an old woman on her deathbed. Despite the decades that have passed for her, he has only aged a few years due to time dilation. The scene is heartbreaking yet beautiful, showing the cost of his mission and the power of their connection that transcended time itself.',
      actorsInScene: ['Matthew McConaughey', 'Ellen Burstyn'],
      createdAt: '2024-01-18T11:00:00Z'
    }
  ],
  '6': [
    {
      id: '6-1',
      title: 'First Date at Diner',
      startTime: '00:25:30',
      endTime: '00:32:15',
      duration: '6m 45s',
      thumbnail: '/api/placeholder/300/169',
      aspectRatio: '16:9',
      availableAspectRatios: ['16:9'],
      tags: ['Romance', 'First Date', 'Diner', 'Conversation', 'Classic'],
      description: 'Harry and Sally have their first date at a cozy diner. They sit across from each other in a booth, sharing stories and getting to know each other. The scene captures the awkwardness and excitement of a first date, with intimate conversation over coffee and pie. The warm lighting and casual atmosphere of the diner creates a perfect setting for their budding connection.',
      actorsInScene: ['Meg Ryan', 'Billy Crystal'],
      createdAt: '2024-01-19T10:00:00Z'
    },
    {
      id: '6-2',
      title: 'I\'ll Have What She\'s Having',
      startTime: '01:05:20',
      endTime: '01:08:45',
      duration: '3m 25s',
      thumbnail: '/api/placeholder/300/169',
      aspectRatio: '16:9',
      availableAspectRatios: ['16:9'],
      tags: ['Iconic', 'Diner', 'Comedy', 'Famous Scene'],
      description: 'The iconic scene where Sally fakes an orgasm in the diner to prove a point to Harry. This legendary moment takes place at Katz\'s Delicatessen, with Sally\'s passionate performance drawing attention from other diners. The scene ends with the famous line from a nearby customer: "I\'ll have what she\'s having."',
      actorsInScene: ['Meg Ryan', 'Billy Crystal'],
      createdAt: '2024-01-19T10:15:00Z'
    },
    {
      id: '6-3',
      title: 'New Year\'s Eve Confession',
      startTime: '01:28:00',
      endTime: '01:32:30',
      duration: '4m 30s',
      thumbnail: '/api/placeholder/300/169',
      aspectRatio: '16:9',
      availableAspectRatios: ['16:9'],
      tags: ['Romance', 'Emotional', 'Confession', 'New Year'],
      description: 'Harry finally confesses his love to Sally on New Year\'s Eve. After years of friendship and denial, he realizes he wants to spend the rest of his life with her. The emotional scene shows the culmination of their relationship, with Harry expressing his true feelings in a heartfelt moment.',
      actorsInScene: ['Meg Ryan', 'Billy Crystal'],
      createdAt: '2024-01-19T10:30:00Z'
    }
  ]
};

