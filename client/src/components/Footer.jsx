import { Link } from 'react-router-dom';
import { ShieldCheck, Phone, Mail, MapPin, ExternalLink } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="nise-footer no-print-drm">
      <div className="container">
        <div className="nise-footer-grid">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
              <div style={{ background: '#FFFFFF', padding: '6px 10px', borderRadius: 10, display: 'inline-flex', alignItems: 'center' }}>
                <img
                  src="/nise-logo.png"
                  alt="NISE - National Institute of Skill Education"
                  style={{ height: 38, width: 'auto', display: 'block', objectFit: 'contain' }}
                />
              </div>
              <div>
                <div style={{ color: '#fff', fontWeight: 700, fontSize: 15 }}>Digital Knowledge Platform</div>
                <div style={{ color: '#F97316', fontSize: 11, fontWeight: 600 }}>
                  National Institute of Skill Education
                </div>
              </div>
            </div>
            <p style={{ fontSize: 13.5, lineHeight: 1.7, margin: '0 0 12px', color: '#94A3B8' }}>
              Your One-Stop Learning Hub for Academic & Industrial Safety Education. ISO 45001, ISO 14001 & ISO 9001 Certified Institution.
            </p>
          </div>

          <div>
            <h4>MSBTE Diplomas</h4>
            <ul className="nise-footer-links">
              <li><Link to="/catalog?pillar=MSBTE&course=FR">FR — Fire & Safety</Link></li>
              <li><Link to="/catalog?pillar=MSBTE&course=FS">FS — Industrial Safety</Link></li>
              <li><Link to="/catalog?pillar=MSBTE&course=ADIS">ADIS — Adv. Industrial Safety</Link></li>
              <li><Link to="/catalog?pillar=MSBTE&course=EZ">EZ — Environmental Engg.</Link></li>
            </ul>
          </div>

          <div>
            <h4>Platform Modules</h4>
            <ul className="nise-footer-links">
              <li><Link to="/catalog">All 16 Knowledge Categories</Link></li>
              <li><Link to="/catalog?pillar=INDUSTRIES">Industrial Training Content</Link></li>
              <li><Link to="/library">My Library (DRM Reader)</Link></li>
              <li><Link to="/mock-test">MCQ Mock Test Portal</Link></li>
              <li>
                <a href="https://niseskill.com/" target="_blank" rel="noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  Main Website (niseskill.com) <ExternalLink size={12} />
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h4>Policies & Support</h4>
            <ul className="nise-footer-links">
              <li style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <MapPin size={14} color="#F97316" /> Mumbai, Maharashtra, India
              </li>
              <li style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Phone size={14} color="#F97316" /> +91 9858616158 / +91 9930200205
              </li>
              <li style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Mail size={14} color="#F97316" /> info@niseskill.com
              </li>
              <li><Link to="/privacy-policy">Privacy Policy</Link></li>
              <li><Link to="/terms">Terms & Conditions</Link></li>
              <li><Link to="/refund-policy">Refund & Cancellation Policy</Link></li>
              <li><Link to="/contact">Contact Us</Link></li>
            </ul>
          </div>
        </div>

        <div className="nise-footer-bottom">
          <span>© {new Date().getFullYear()} National Institute of Skill Education (NISE). All rights reserved.</span>
          {/* <span>Protected Digital Library</span> */}
        </div>
      </div>
    </footer>
  );
}
