export interface ProjectFile {
  id: string;
  name: string;
  type: 'video' | 'image' | 'document' | 'folder';
  size?: number;
  uploadedAt: string;
  uploadedBy: string;
  url?: string;
  thumbnailUrl?: string;
  children?: ProjectFile[]; // For folders
  metadata?: {
    linkedToMovie?: string;
    linkedToMovieTitle?: string;
    linkedAt?: string;
    [key: string]: any;
  };
}

export interface Project {
  id: string;
  name: string;
  description?: string;
  clientName?: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  files: ProjectFile[];
  color?: string; // For project badge color
  imageUrl?: string; // For project image
}

export const mockProjects: Project[] = [
  {
    id: 'project-1',
    name: 'Nike Campaign 2024',
    description: 'Q4 marketing campaign assets',
    clientName: 'Nike',
    createdAt: '2024-01-15',
    updatedAt: '2024-12-10',
    createdBy: 'John Doe',
    color: 'bg-red-500',
    files: [
      {
        id: 'file-1',
        name: 'Final Cut',
        type: 'folder',
        uploadedAt: '2024-12-01',
        uploadedBy: 'John Doe',
        children: [
          {
            id: 'file-1-1',
            name: 'nike-campaign-final.mp4',
            type: 'video',
            size: 125000000,
            uploadedAt: '2024-12-05',
            uploadedBy: 'John Doe',
            url: '/api/placeholder/video',
            thumbnailUrl: '/api/placeholder/300/200',
          },
          {
            id: 'file-1-2',
            name: 'nike-campaign-alt.mp4',
            type: 'video',
            size: 98000000,
            uploadedAt: '2024-12-06',
            uploadedBy: 'Jane Smith',
            url: '/api/placeholder/video',
            thumbnailUrl: '/api/placeholder/300/200',
          },
        ],
      },
      {
        id: 'file-2',
        name: 'Branding Assets',
        type: 'folder',
        uploadedAt: '2024-12-02',
        uploadedBy: 'John Doe',
        children: [
          {
            id: 'file-2-1',
            name: 'nike-logo.png',
            type: 'image',
            size: 2500000,
            uploadedAt: '2024-12-02',
            uploadedBy: 'John Doe',
            url: '/api/placeholder/image',
            thumbnailUrl: '/api/placeholder/200/200',
          },
        ],
      },
      {
        id: 'file-3',
        name: 'nike-rough-cut.mp4',
        type: 'video',
        size: 156000000,
        uploadedAt: '2024-12-08',
        uploadedBy: 'Jane Smith',
        url: '/api/placeholder/video',
        thumbnailUrl: '/api/placeholder/300/200',
      },
    ],
  },
  {
    id: 'project-2',
    name: 'Apple Product Launch',
    description: 'Spring product reveal assets',
    clientName: 'Apple',
    createdAt: '2024-02-20',
    updatedAt: '2024-12-09',
    createdBy: 'Sarah Johnson',
    color: 'bg-gray-500',
    files: [
      {
        id: 'file-4',
        name: 'Product Videos',
        type: 'folder',
        uploadedAt: '2024-12-01',
        uploadedBy: 'Sarah Johnson',
        children: [
          {
            id: 'file-4-1',
            name: 'iphone-15-pro-demo.mp4',
            type: 'video',
            size: 210000000,
            uploadedAt: '2024-12-07',
            uploadedBy: 'Sarah Johnson',
            url: '/api/placeholder/video',
            thumbnailUrl: '/api/placeholder/300/200',
          },
        ],
      },
      {
        id: 'file-5',
        name: 'apple-launch-trailer.mp4',
        type: 'video',
        size: 189000000,
        uploadedAt: '2024-12-09',
        uploadedBy: 'Mike Chen',
        url: '/api/placeholder/video',
        thumbnailUrl: '/api/placeholder/300/200',
      },
    ],
  },
  {
    id: 'project-3',
    name: 'Coca-Cola Holiday Campaign',
    description: 'Winter holiday marketing materials',
    clientName: 'Coca-Cola',
    createdAt: '2024-11-01',
    updatedAt: '2024-12-10',
    createdBy: 'Emily Davis',
    color: 'bg-red-600',
    files: [
      {
        id: 'file-6',
        name: 'coca-cola-holiday-ad.mp4',
        type: 'video',
        size: 145000000,
        uploadedAt: '2024-12-10',
        uploadedBy: 'Emily Davis',
        url: '/api/placeholder/video',
        thumbnailUrl: '/api/placeholder/300/200',
      },
    ],
  },
];

export function getProjectById(id: string): Project | undefined {
  return mockProjects.find(project => project.id === id);
}

export function getAllProjects(): Project[] {
  return mockProjects;
}



