'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Sidebar from '@/components/Sidebar';
import SecondarySidebar from '@/components/SecondarySidebar';

interface Issue {
  id: string;
  type: 'title-request' | 'content-issue' | 'metadata-issue' | 'broken-link' | 'other';
  title: string;
  description: string;
  status: 'open' | 'in-progress' | 'resolved' | 'closed';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  assignedTo?: string;
  relatedContent?: {
    id: string;
    title: string;
    type: 'movie' | 'series' | 'clip' | 'project';
  };
  tags: string[];
}

const mockIssues: Issue[] = [
  {
    id: '1',
    type: 'title-request',
    title: 'Request: Add "The Matrix Resurrections"',
    description: 'Please add The Matrix Resurrections (2021) to the DAM. This title is needed for upcoming marketing campaigns.',
    status: 'open',
    priority: 'high',
    createdAt: '2024-12-01T10:00:00Z',
    updatedAt: '2024-12-01T10:00:00Z',
    createdBy: 'You',
    tags: ['request', 'movie'],
  },
  {
    id: '2',
    type: 'metadata-issue',
    title: 'Missing metadata for "Interstellar"',
    description: 'The Interstellar entry is missing director information and several cast members. Please update the metadata.',
    status: 'in-progress',
    priority: 'medium',
    createdAt: '2024-11-28T14:30:00Z',
    updatedAt: '2024-12-05T09:15:00Z',
    createdBy: 'John Doe',
    assignedTo: 'You',
    relatedContent: {
      id: 'interstellar',
      title: 'Interstellar',
      type: 'movie',
    },
    tags: ['metadata', 'movie'],
  },
  {
    id: '3',
    type: 'broken-link',
    title: 'Broken video link for "Docking Scene" clip',
    description: 'The video file for the "Docking Scene" clip from Interstellar is not loading. The link appears to be broken.',
    status: 'open',
    priority: 'urgent',
    createdAt: '2024-12-07T16:45:00Z',
    updatedAt: '2024-12-07T16:45:00Z',
    createdBy: 'Sarah Johnson',
    relatedContent: {
      id: 'docking-scene',
      title: 'Docking Scene',
      type: 'clip',
    },
    tags: ['video', 'clip', 'broken-link'],
  },
  {
    id: '4',
    type: 'content-issue',
    title: 'Low quality thumbnail for "The Dark Knight"',
    description: 'The thumbnail image for The Dark Knight is low resolution and should be replaced with a higher quality version.',
    status: 'resolved',
    priority: 'low',
    createdAt: '2024-11-20T11:20:00Z',
    updatedAt: '2024-12-03T13:00:00Z',
    createdBy: 'Mike Chen',
    assignedTo: 'You',
    relatedContent: {
      id: 'dark-knight',
      title: 'The Dark Knight',
      type: 'movie',
    },
    tags: ['thumbnail', 'quality'],
  },
  {
    id: '5',
    type: 'title-request',
    title: 'Request: Add "Stranger Things" Season 5',
    description: 'Please add Stranger Things Season 5 when it becomes available. This is a high-priority request for the marketing team.',
    status: 'open',
    priority: 'high',
    createdAt: '2024-12-08T09:00:00Z',
    updatedAt: '2024-12-08T09:00:00Z',
    createdBy: 'Emily Davis',
    tags: ['request', 'series'],
  },
];

const getTypeLabel = (type: Issue['type']) => {
  switch (type) {
    case 'title-request':
      return 'Title Request';
    case 'content-issue':
      return 'Content Issue';
    case 'metadata-issue':
      return 'Metadata Issue';
    case 'broken-link':
      return 'Broken Link';
    case 'other':
      return 'Other';
  }
};

const getTypeColor = (type: Issue['type']) => {
  switch (type) {
    case 'title-request':
      return 'bg-blue-500/20 text-blue-400 border-blue-500/30';
    case 'content-issue':
      return 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30';
    case 'metadata-issue':
      return 'bg-purple-500/20 text-purple-400 border-purple-500/30';
    case 'broken-link':
      return 'bg-red-500/20 text-red-400 border-red-500/30';
    case 'other':
      return 'bg-gray-500/20 text-gray-400 border-gray-500/30';
  }
};

const getStatusColor = (status: Issue['status']) => {
  switch (status) {
    case 'open':
      return 'bg-gray-500/20 text-gray-400 border-gray-500/30';
    case 'in-progress':
      return 'bg-blue-500/20 text-blue-400 border-blue-500/30';
    case 'resolved':
      return 'bg-green-500/20 text-green-400 border-green-500/30';
    case 'closed':
      return 'bg-gray-600/20 text-gray-500 border-gray-600/30';
  }
};

const getPriorityColor = (priority: Issue['priority']) => {
  switch (priority) {
    case 'low':
      return 'text-gray-400';
    case 'medium':
      return 'text-yellow-400';
    case 'high':
      return 'text-orange-400';
    case 'urgent':
      return 'text-red-400';
  }
};

export default function MyIssuesPage() {
  const router = useRouter();
  const [issues, setIssues] = useState<Issue[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<'all' | Issue['status']>('all');
  const [filterType, setFilterType] = useState<'all' | Issue['type']>('all');
  const [filterPriority, setFilterPriority] = useState<'all' | Issue['priority']>('all');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const loadIssues = async () => {
      setIsLoading(true);
      
      // Load from localStorage if available, otherwise use mock data
      if (typeof window !== 'undefined') {
        const storedIssues = localStorage.getItem('issues');
        if (storedIssues) {
          try {
            const parsed = JSON.parse(storedIssues);
            setIssues(parsed);
          } catch (error) {
            console.error('Error parsing stored issues:', error);
            setIssues(mockIssues);
          }
        } else {
          setIssues(mockIssues);
        }
      } else {
        setIssues(mockIssues);
      }
      
      setIsLoading(false);
    };

    loadIssues();
  }, []);

  const filteredIssues = issues.filter((issue) => {
    const matchesStatus = filterStatus === 'all' || issue.status === filterStatus;
    const matchesType = filterType === 'all' || issue.type === filterType;
    const matchesPriority = filterPriority === 'all' || issue.priority === filterPriority;
    const matchesSearch =
      searchQuery === '' ||
      issue.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      issue.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      issue.tags.some((tag) => tag.toLowerCase().includes(searchQuery.toLowerCase()));

    return matchesStatus && matchesType && matchesPriority && matchesSearch;
  });

  const handleStatusChange = (issueId: string, newStatus: Issue['status']) => {
    const updated = issues.map((issue) =>
      issue.id === issueId
        ? { ...issue, status: newStatus, updatedAt: new Date().toISOString() }
        : issue
    );
    setIssues(updated);
    
    if (typeof window !== 'undefined') {
      localStorage.setItem('issues', JSON.stringify(updated));
    }
  };

  const handleDeleteIssue = (issueId: string) => {
    const updated = issues.filter((issue) => issue.id !== issueId);
    setIssues(updated);
    
    if (typeof window !== 'undefined') {
      localStorage.setItem('issues', JSON.stringify(updated));
    }
  };

  const handleRelatedContentClick = (content: Issue['relatedContent']) => {
    if (!content) return;
    
    const basePath =
      content.type === 'movie' ? '/movie' :
      content.type === 'series' ? '/series' :
      content.type === 'clip' ? '/clip' :
      '/projects';
    
    router.push(`${basePath}/${content.id}`);
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffDays === 0) {
      return 'Today';
    } else if (diffDays === 1) {
      return 'Yesterday';
    } else if (diffDays < 7) {
      return `${diffDays} days ago`;
    } else {
      return date.toLocaleDateString();
    }
  };

  const stats = {
    total: issues.length,
    open: issues.filter((i) => i.status === 'open').length,
    inProgress: issues.filter((i) => i.status === 'in-progress').length,
    resolved: issues.filter((i) => i.status === 'resolved').length,
  };

  return (
    <div className="flex h-screen bg-[#0f0f0f]">
      <Sidebar />
      <SecondarySidebar />
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#2a2a2a]">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h1 className="text-2xl font-semibold text-white mb-1">My Issues</h1>
              <p className="text-gray-400 text-sm">
                Track and manage issues, requests, and tasks
              </p>
            </div>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-4 gap-4 mt-4">
            <div className="bg-[#171717] border border-[#2a2a2a] rounded-lg p-3">
              <div className="text-gray-400 text-xs mb-1">Total</div>
              <div className="text-white text-lg font-semibold">{stats.total}</div>
            </div>
            <div className="bg-[#171717] border border-[#2a2a2a] rounded-lg p-3">
              <div className="text-gray-400 text-xs mb-1">Open</div>
              <div className="text-white text-lg font-semibold">{stats.open}</div>
            </div>
            <div className="bg-[#171717] border border-[#2a2a2a] rounded-lg p-3">
              <div className="text-gray-400 text-xs mb-1">In Progress</div>
              <div className="text-white text-lg font-semibold">{stats.inProgress}</div>
            </div>
            <div className="bg-[#171717] border border-[#2a2a2a] rounded-lg p-3">
              <div className="text-gray-400 text-xs mb-1">Resolved</div>
              <div className="text-white text-lg font-semibold">{stats.resolved}</div>
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="px-6 py-4 border-b border-[#2a2a2a] bg-[#171717]">
          <div className="flex flex-wrap items-center gap-4">
            {/* Search */}
            <div className="flex-1 min-w-[200px]">
              <input
                type="text"
                placeholder="Search issues..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full px-4 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-[#404040] text-sm"
              />
            </div>

            {/* Status Filter */}
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as typeof filterStatus)}
              className="px-4 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg text-white text-sm focus:outline-none focus:border-[#404040]"
            >
              <option value="all">All Status</option>
              <option value="open">Open</option>
              <option value="in-progress">In Progress</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </select>

            {/* Type Filter */}
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value as typeof filterType)}
              className="px-4 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg text-white text-sm focus:outline-none focus:border-[#404040]"
            >
              <option value="all">All Types</option>
              <option value="title-request">Title Request</option>
              <option value="content-issue">Content Issue</option>
              <option value="metadata-issue">Metadata Issue</option>
              <option value="broken-link">Broken Link</option>
              <option value="other">Other</option>
            </select>

            {/* Priority Filter */}
            <select
              value={filterPriority}
              onChange={(e) => setFilterPriority(e.target.value as typeof filterPriority)}
              className="px-4 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg text-white text-sm focus:outline-none focus:border-[#404040]"
            >
              <option value="all">All Priorities</option>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          {isLoading ? (
            <div className="flex items-center justify-center h-full">
              <div className="flex flex-col items-center gap-4">
                <div className="w-8 h-8 border-2 border-gray-600 border-t-white rounded-full animate-spin"></div>
                <p className="text-gray-400 text-sm">Loading issues...</p>
              </div>
            </div>
          ) : filteredIssues.length === 0 ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-center">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={1.5}
                  stroke="currentColor"
                  className="w-16 h-16 text-gray-600 mx-auto mb-4"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <p className="text-gray-400 text-lg mb-2">No issues found</p>
                <p className="text-gray-500 text-sm">
                  {searchQuery || filterStatus !== 'all' || filterType !== 'all' || filterPriority !== 'all'
                    ? 'Try adjusting your filters'
                    : 'All issues are resolved!'}
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredIssues.map((issue) => (
                <div
                  key={issue.id}
                  className="bg-[#171717] border border-[#2a2a2a] rounded-lg p-5 hover:border-[#404040] transition-colors"
                >
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-2 flex-wrap">
                        <span className={`px-2 py-1 rounded text-xs font-medium border ${getTypeColor(issue.type)}`}>
                          {getTypeLabel(issue.type)}
                        </span>
                        <span className={`px-2 py-1 rounded text-xs font-medium border ${getStatusColor(issue.status)}`}>
                          {issue.status.charAt(0).toUpperCase() + issue.status.slice(1).replace('-', ' ')}
                        </span>
                        <span className={`text-xs font-medium ${getPriorityColor(issue.priority)}`}>
                          {issue.priority.charAt(0).toUpperCase() + issue.priority.slice(1)} Priority
                        </span>
                      </div>
                      <h3 className="text-white font-medium text-base mb-2">{issue.title}</h3>
                      <p className="text-gray-400 text-sm mb-3 line-clamp-2">{issue.description}</p>
                      
                      {issue.relatedContent && (
                        <button
                          onClick={() => handleRelatedContentClick(issue.relatedContent)}
                          className="text-blue-400 hover:text-blue-300 text-sm mb-3 flex items-center gap-1"
                        >
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            fill="none"
                            viewBox="0 0 24 24"
                            strokeWidth={2}
                            stroke="currentColor"
                            className="w-4 h-4"
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
                          </svg>
                          View: {issue.relatedContent.title}
                        </button>
                      )}

                      <div className="flex items-center gap-4 text-xs text-gray-500">
                        <span>Created by {issue.createdBy}</span>
                        <span>•</span>
                        <span>{formatDate(issue.createdAt)}</span>
                        {issue.assignedTo && (
                          <>
                            <span>•</span>
                            <span>Assigned to {issue.assignedTo}</span>
                          </>
                        )}
                      </div>

                      {issue.tags.length > 0 && (
                        <div className="flex items-center gap-2 mt-3 flex-wrap">
                          {issue.tags.map((tag, idx) => (
                            <span
                              key={idx}
                              className="px-2 py-0.5 bg-[#0f0f0f] border border-[#2a2a2a] rounded text-xs text-gray-400"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 ml-4">
                      {/* Status Dropdown */}
                      <select
                        value={issue.status}
                        onChange={(e) => handleStatusChange(issue.id, e.target.value as Issue['status'])}
                        className="px-3 py-1.5 bg-[#0f0f0f] border border-[#2a2a2a] rounded text-white text-xs focus:outline-none focus:border-[#404040]"
                      >
                        <option value="open">Open</option>
                        <option value="in-progress">In Progress</option>
                        <option value="resolved">Resolved</option>
                        <option value="closed">Closed</option>
                      </select>

                      {/* Delete Button */}
                      <button
                        onClick={() => handleDeleteIssue(issue.id)}
                        className="p-1.5 text-gray-400 hover:text-red-400 transition-colors"
                        title="Delete issue"
                      >
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          fill="none"
                          viewBox="0 0 24 24"
                          strokeWidth={2}
                          stroke="currentColor"
                          className="w-4 h-4"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
                        </svg>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}




