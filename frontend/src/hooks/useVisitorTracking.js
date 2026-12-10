import { useEffect } from 'react';
import axios from 'axios';
import { isOnWebsite } from '../lib/sitePaths';

const useVisitorTracking = () => {
  useEffect(() => {
    const trackVisit = async () => {
      // A session in the OS, admin or auth flows is not a website visit.
      if (!isOnWebsite()) return;
      // Check if already tracked in this session
      if (sessionStorage.getItem('visitTracked')) return;

      try {
        const referrer = document.referrer;
        
        await axios.post(`${import.meta.env.VITE_BACKEND_URL}/api/analytics/track`, {
          referrer
        });

        // Mark as tracked for this session (browser tab)
        sessionStorage.setItem('visitTracked', 'true');
      } catch (error) {
        console.error('Visitor tracking failed', error);
        // Do nothing, silent failure is preferred for analytics
      }
    };

    trackVisit();
  }, []);
};

export default useVisitorTracking;
