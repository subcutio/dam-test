// Quick test to see what's in localStorage
if (typeof window !== 'undefined') {
  const data = localStorage.getItem('uploaded_content');
  console.log('Uploaded content:', data ? JSON.parse(data) : 'No data');
}
