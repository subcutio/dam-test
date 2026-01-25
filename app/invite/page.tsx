'use client';

import { useState } from 'react';
import Sidebar from '@/components/Sidebar';
import SecondarySidebar from '@/components/SecondarySidebar';

interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: 'Admin' | 'Editor' | 'Viewer';
  avatar?: string;
  status: 'Active' | 'Pending';
  invitedBy: string;
  invitedAt: string;
  permissions: {
    view: boolean;
    upload: boolean;
    edit: boolean;
    delete: boolean;
    manageTeam: boolean;
    manageSettings: boolean;
  };
}

const getPermissionsForRole = (role: 'Admin' | 'Editor' | 'Viewer') => {
  switch (role) {
    case 'Admin':
      return {
        view: true,
        upload: true,
        edit: true,
        delete: true,
        manageTeam: true,
        manageSettings: true,
      };
    case 'Editor':
      return {
        view: true,
        upload: true,
        edit: true,
        delete: false,
        manageTeam: false,
        manageSettings: false,
      };
    case 'Viewer':
      return {
        view: true,
        upload: false,
        edit: false,
        delete: false,
        manageTeam: false,
        manageSettings: false,
      };
  }
};

const mockTeamMembers: TeamMember[] = [
  {
    id: '1',
    name: 'John Doe',
    email: 'john.doe@example.com',
    role: 'Admin',
    status: 'Active',
    invitedBy: 'You',
    invitedAt: '2024-01-15',
    permissions: getPermissionsForRole('Admin'),
  },
  {
    id: '2',
    name: 'Sarah Johnson',
    email: 'sarah.j@example.com',
    role: 'Editor',
    status: 'Active',
    invitedBy: 'John Doe',
    invitedAt: '2024-02-20',
    permissions: getPermissionsForRole('Editor'),
  },
  {
    id: '3',
    name: 'Mike Chen',
    email: 'mike.chen@example.com',
    role: 'Editor',
    status: 'Active',
    invitedBy: 'You',
    invitedAt: '2024-03-10',
    permissions: getPermissionsForRole('Editor'),
  },
  {
    id: '4',
    name: 'Emily Davis',
    email: 'emily.davis@example.com',
    role: 'Viewer',
    status: 'Pending',
    invitedBy: 'Sarah Johnson',
    invitedAt: '2024-12-08',
    permissions: getPermissionsForRole('Viewer'),
  },
  {
    id: '5',
    name: 'Alex Rodriguez',
    email: 'alex.r@example.com',
    role: 'Viewer',
    status: 'Pending',
    invitedBy: 'You',
    invitedAt: '2024-12-10',
    permissions: getPermissionsForRole('Viewer'),
  },
];

export default function InvitePage() {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'Admin' | 'Editor' | 'Viewer'>('Viewer');
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>(mockTeamMembers);
  const [isInviting, setIsInviting] = useState(false);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;

    setIsInviting(true);
    
    // Simulate API call
    setTimeout(() => {
      const newMember: TeamMember = {
        id: Date.now().toString(),
        name: email.split('@')[0],
        email: email.trim(),
        role,
        status: 'Pending',
        invitedBy: 'You',
        invitedAt: new Date().toISOString().split('T')[0],
        permissions: getPermissionsForRole(role),
      };
      
      setTeamMembers([newMember, ...teamMembers]);
      setEmail('');
      setIsInviting(false);
    }, 1000);
  };

  const handleRemoveMember = (id: string) => {
    setTeamMembers(teamMembers.filter(m => m.id !== id));
  };

  const handleRoleChange = (id: string, newRole: 'Admin' | 'Editor' | 'Viewer') => {
    setTeamMembers(teamMembers.map(m => 
      m.id === id 
        ? { ...m, role: newRole, permissions: getPermissionsForRole(newRole) }
        : m
    ));
  };

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map(n => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  const getRoleColor = (role: string) => {
    switch (role) {
      case 'Admin':
        return 'bg-gray-800/50 text-gray-300 border-gray-700';
      case 'Editor':
        return 'bg-gray-800/50 text-gray-300 border-gray-700';
      case 'Viewer':
        return 'bg-gray-800/50 text-gray-400 border-gray-700';
      default:
        return 'bg-gray-800/50 text-gray-400 border-gray-700';
    }
  };

  return (
    <div className="flex h-screen bg-[#0f0f0f]">
      <Sidebar />
      <SecondarySidebar />
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#2a2a2a]">
          <h1 className="text-2xl font-semibold text-white mb-1">Invite People</h1>
          <p className="text-gray-400 text-sm">
            Add team members to collaborate on your DAM
          </p>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-6">
          <div className="max-w-4xl mx-auto space-y-6">
            {/* Invite Form */}
            <div className="bg-[#171717] border border-[#2a2a2a] rounded-lg p-6">
              <h2 className="text-lg font-medium text-white mb-4">Invite New Member</h2>
              <form onSubmit={handleInvite} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-gray-300 mb-2">
                      Email Address
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="colleague@example.com"
                      className="w-full px-4 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-[#404040]"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-2">
                      Role
                    </label>
                    <select
                      value={role}
                      onChange={(e) => setRole(e.target.value as 'Admin' | 'Editor' | 'Viewer')}
                      className="w-full px-4 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg text-white focus:outline-none focus:border-[#404040]"
                    >
                      <option value="Viewer">Viewer</option>
                      <option value="Editor">Editor</option>
                      <option value="Admin">Admin</option>
                    </select>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={isInviting}
                  className="px-4 py-2 bg-white text-black rounded-lg hover:bg-gray-200 transition-colors text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isInviting ? 'Sending...' : 'Send Invitation'}
                </button>
              </form>
            </div>

            {/* Team Members List */}
            <div className="bg-[#171717] border border-[#2a2a2a] rounded-lg p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-medium text-white">Team Members</h2>
                <span className="text-sm text-gray-400">
                  {teamMembers.length} {teamMembers.length === 1 ? 'member' : 'members'}
                </span>
              </div>

              <div className="space-y-3">
                {teamMembers.map((member) => (
                  <div
                    key={member.id}
                    className="bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg hover:border-[#404040] transition-colors"
                  >
                    <div className="p-4">
                      <div className="flex items-start justify-between mb-4">
                        <div className="flex items-center gap-4 flex-1">
                          {/* Avatar */}
                          <div className="w-10 h-10 rounded-full bg-black border border-[#2a2a2a] flex items-center justify-center text-gray-300 font-semibold text-sm">
                            {member.avatar ? (
                              <img src={member.avatar} alt={member.name} className="w-full h-full rounded-full" />
                            ) : (
                              getInitials(member.name)
                            )}
                          </div>

                          {/* Info */}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              <h3 className="text-white font-medium text-sm">{member.name}</h3>
                              {member.status === 'Pending' && (
                                <span className="px-2 py-0.5 bg-yellow-500/20 text-yellow-400 rounded text-xs">
                                  Pending
                                </span>
                              )}
                            </div>
                            <p className="text-gray-400 text-xs truncate">{member.email}</p>
                            <span className="text-gray-500 text-xs mt-1 block">
                              Invited by {member.invitedBy} • {new Date(member.invitedAt).toLocaleDateString()}
                            </span>
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="flex items-center gap-2">
                          {member.status === 'Pending' && (
                            <button
                              onClick={() => handleRemoveMember(member.id)}
                              className="px-3 py-1.5 text-xs text-gray-400 hover:text-red-400 transition-colors"
                            >
                              Cancel
                            </button>
                          )}
                          {member.status === 'Active' && (
                            <button
                              onClick={() => handleRemoveMember(member.id)}
                              className="px-3 py-1.5 text-xs text-gray-400 hover:text-red-400 transition-colors"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Role Toggle */}
                      <div className="mb-4">
                        <label className="block text-xs text-gray-400 mb-2">Role</label>
                        <div className="flex gap-2">
                          <button
                            onClick={() => handleRoleChange(member.id, 'Viewer')}
                            className={`flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                              member.role === 'Viewer'
                                ? 'bg-white text-black'
                                : 'bg-[#171717] border border-[#2a2a2a] text-gray-400 hover:text-white hover:border-[#404040]'
                            }`}
                          >
                            Viewer
                          </button>
                          <button
                            onClick={() => handleRoleChange(member.id, 'Editor')}
                            className={`flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                              member.role === 'Editor'
                                ? 'bg-white text-black'
                                : 'bg-[#171717] border border-[#2a2a2a] text-gray-400 hover:text-white hover:border-[#404040]'
                            }`}
                          >
                            Editor
                          </button>
                          <button
                            onClick={() => handleRoleChange(member.id, 'Admin')}
                            className={`flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                              member.role === 'Admin'
                                ? 'bg-white text-black'
                                : 'bg-[#171717] border border-[#2a2a2a] text-gray-400 hover:text-white hover:border-[#404040]'
                            }`}
                          >
                            Admin
                          </button>
                        </div>
                      </div>

                      {/* Permissions */}
                      <div className="pt-4 border-t border-[#2a2a2a]">
                        <label className="block text-xs text-gray-400 mb-3">Permissions</label>
                        <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                          <div className="flex items-center gap-2">
                            {member.permissions.view ? (
                              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4 text-gray-400">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                              </svg>
                            ) : (
                              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4 text-gray-600">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                              </svg>
                            )}
                            <span className="text-xs text-gray-400">View</span>
                          </div>
                          <div className="flex items-center gap-2">
                            {member.permissions.upload ? (
                              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4 text-gray-400">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                              </svg>
                            ) : (
                              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4 text-gray-600">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                              </svg>
                            )}
                            <span className="text-xs text-gray-400">Upload</span>
                          </div>
                          <div className="flex items-center gap-2">
                            {member.permissions.edit ? (
                              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4 text-gray-400">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                              </svg>
                            ) : (
                              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4 text-gray-600">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                              </svg>
                            )}
                            <span className="text-xs text-gray-400">Edit</span>
                          </div>
                          <div className="flex items-center gap-2">
                            {member.permissions.delete ? (
                              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4 text-gray-400">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                              </svg>
                            ) : (
                              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4 text-gray-600">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                              </svg>
                            )}
                            <span className="text-xs text-gray-400">Delete</span>
                          </div>
                          <div className="flex items-center gap-2">
                            {member.permissions.manageTeam ? (
                              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4 text-gray-400">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                              </svg>
                            ) : (
                              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4 text-gray-600">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                              </svg>
                            )}
                            <span className="text-xs text-gray-400">Manage Team</span>
                          </div>
                          <div className="flex items-center gap-2">
                            {member.permissions.manageSettings ? (
                              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4 text-gray-400">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                              </svg>
                            ) : (
                              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4 text-gray-600">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                              </svg>
                            )}
                            <span className="text-xs text-gray-400">Manage Settings</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

          </div>
        </div>
      </main>
    </div>
  );
}

