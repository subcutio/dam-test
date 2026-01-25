'use client';

import { useState, useEffect, useRef } from 'react';
import Sidebar from '@/components/Sidebar';
import SecondarySidebar from '@/components/SecondarySidebar';

interface TeamSettings {
  teamName: string;
  logo: string | null;
  logoFile: File | null;
  primaryColor: string;
  description: string;
}

export default function SettingsPage() {
  const [settings, setSettings] = useState<TeamSettings>({
    teamName: 'THE FILM ZONE',
    logo: null,
    logoFile: null,
    primaryColor: '#000000',
    description: '',
  });
  const [isSaving, setIsSaving] = useState(false);
  const [showSuccessMessage, setShowSuccessMessage] = useState(false);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const savedSettings = localStorage.getItem('teamSettings');
      if (savedSettings) {
        try {
          const parsed = JSON.parse(savedSettings);
          setSettings(parsed);
          if (parsed.logo) {
            setLogoPreview(parsed.logo);
          }
        } catch (error) {
          console.error('Error parsing saved settings:', error);
        }
      }
    }
  }, []);

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Validate file type
      if (!file.type.startsWith('image/')) {
        alert('Please select an image file');
        return;
      }

      // Validate file size (max 5MB)
      if (file.size > 5 * 1024 * 1024) {
        alert('Image size must be less than 5MB');
        return;
      }

      setSettings((prev) => ({ ...prev, logoFile: file }));
      
      // Create preview
      const reader = new FileReader();
      reader.onloadend = () => {
        setLogoPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleRemoveLogo = () => {
    setSettings((prev) => ({ ...prev, logo: null, logoFile: null }));
    setLogoPreview(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSave = async () => {
    setIsSaving(true);

    // Simulate API call
    await new Promise(resolve => setTimeout(resolve, 1000));

    // Convert logo file to base64 if new logo is uploaded
    let logoData = settings.logo;
    if (settings.logoFile) {
      const reader = new FileReader();
      reader.onloadend = () => {
        logoData = reader.result as string;
        const updatedSettings = { ...settings, logo: logoData };
        
        if (typeof window !== 'undefined') {
          localStorage.setItem('teamSettings', JSON.stringify(updatedSettings));
        }
        
        setIsSaving(false);
        setShowSuccessMessage(true);
        setTimeout(() => setShowSuccessMessage(false), 3000);
      };
      reader.readAsDataURL(settings.logoFile);
    } else {
      const updatedSettings = { ...settings, logo: logoData };
      
      if (typeof window !== 'undefined') {
        localStorage.setItem('teamSettings', JSON.stringify(updatedSettings));
      }
      
      setIsSaving(false);
      setShowSuccessMessage(true);
      setTimeout(() => setShowSuccessMessage(false), 3000);
    }
  };

  return (
    <div className="flex h-screen bg-[#0f0f0f]">
      <Sidebar />
      <SecondarySidebar />
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#2a2a2a]">
          <h1 className="text-2xl font-semibold text-white mb-1">Team Settings</h1>
          <p className="text-gray-400 text-sm">
            Manage your team name, logo, and preferences
          </p>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-6">
          <div className="max-w-3xl mx-auto space-y-6">
            {showSuccessMessage && (
              <div className="p-3 bg-green-500/20 border border-green-500/30 rounded-lg text-green-400 text-sm">
                ✓ Settings saved successfully!
              </div>
            )}

            {/* Team Name */}
            <div className="bg-[#171717] border border-[#2a2a2a] rounded-lg p-6">
              <h2 className="text-lg font-medium text-white mb-4">Team Name</h2>
              <input
                type="text"
                value={settings.teamName}
                onChange={(e) => setSettings((prev) => ({ ...prev, teamName: e.target.value }))}
                placeholder="Enter team name"
                className="w-full px-4 py-2.5 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-[#404040]"
              />
              <p className="text-gray-500 text-xs mt-2">
                This name will appear in the sidebar and throughout the application
              </p>
            </div>

            {/* Team Logo */}
            <div className="bg-[#171717] border border-[#2a2a2a] rounded-lg p-6">
              <h2 className="text-lg font-medium text-white mb-4">Team Logo</h2>
              
              <div className="flex items-start gap-6">
                {/* Logo Preview */}
                <div className="flex-shrink-0">
                  <div className="w-24 h-24 rounded-lg bg-[#0f0f0f] border border-[#2a2a2a] flex items-center justify-center overflow-hidden">
                    {logoPreview ? (
                      <img
                        src={logoPreview}
                        alt="Team logo"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded bg-black border border-[#2a2a2a] flex items-center justify-center text-white text-xs font-semibold">
                        {settings.teamName.charAt(0).toUpperCase()}
                      </div>
                    )}
                  </div>
                </div>

                {/* Logo Upload Controls */}
                <div className="flex-1 space-y-3">
                  <div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleLogoChange}
                      className="hidden"
                      id="logo-upload"
                    />
                    <label
                      htmlFor="logo-upload"
                      className="inline-block px-4 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg text-white text-sm hover:border-[#404040] transition-colors cursor-pointer"
                    >
                      Upload Logo
                    </label>
                  </div>
                  
                  {(logoPreview || settings.logo) && (
                    <button
                      onClick={handleRemoveLogo}
                      className="px-4 py-2 text-red-400 hover:text-red-300 text-sm transition-colors"
                    >
                      Remove Logo
                    </button>
                  )}

                  <p className="text-gray-500 text-xs">
                    Recommended: Square image, at least 256x256 pixels. Max file size: 5MB
                  </p>
                </div>
              </div>
            </div>

            {/* Primary Color */}
            <div className="bg-[#171717] border border-[#2a2a2a] rounded-lg p-6">
              <h2 className="text-lg font-medium text-white mb-4">Primary Color</h2>
              <div className="flex items-center gap-4">
                <input
                  type="color"
                  value={settings.primaryColor}
                  onChange={(e) => setSettings((prev) => ({ ...prev, primaryColor: e.target.value }))}
                  className="w-16 h-16 rounded-lg border border-[#2a2a2a] cursor-pointer"
                />
                <div className="flex-1">
                  <input
                    type="text"
                    value={settings.primaryColor}
                    onChange={(e) => setSettings((prev) => ({ ...prev, primaryColor: e.target.value }))}
                    placeholder="#000000"
                    className="w-full px-4 py-2.5 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-[#404040] font-mono text-sm"
                  />
                </div>
              </div>
              <p className="text-gray-500 text-xs mt-2">
                This color will be used for accents and branding throughout the application
              </p>
            </div>

            {/* Team Description */}
            <div className="bg-[#171717] border border-[#2a2a2a] rounded-lg p-6">
              <h2 className="text-lg font-medium text-white mb-4">Team Description</h2>
              <textarea
                value={settings.description}
                onChange={(e) => setSettings((prev) => ({ ...prev, description: e.target.value }))}
                placeholder="Enter a brief description of your team (optional)"
                rows={4}
                className="w-full px-4 py-2.5 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-[#404040] resize-none"
              />
            </div>

            {/* Save Button */}
            <div className="flex items-center justify-end gap-3 pt-4">
              <button
                onClick={handleSave}
                disabled={isSaving}
                className="px-6 py-2.5 bg-white text-black rounded-lg hover:bg-gray-200 transition-colors text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSaving ? 'Saving...' : 'Save Settings'}
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

