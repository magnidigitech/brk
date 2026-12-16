'use client'

import { MapPin, Phone, Mail, ExternalLink } from 'lucide-react'
import { useLanguage } from '@/components/LanguageContext'
import { parsePhoneNumbers } from '@/lib/roleHelper'

interface ContactClientProps {
  settings: {
    delhiOffice: {
      address: any
      phone: string
      email: string
    }
    stateOffice: {
      address: any
      phone: string
      email: string
    }
  }
}

export default function ContactClient({ settings }: ContactClientProps) {
  const { t, tContent } = useLanguage()

  return (
    <div className="py-16 bg-slate-50 min-h-screen">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Page Header */}
        <div className="text-center mb-16">
          <span className="text-xs font-bold text-saffron-600 tracking-widest uppercase block mb-2">{t('contact.getInTouch')}</span>
          <h1 className="text-4xl font-extrabold text-navy-900 tracking-tight mb-4">
            {t('contact.header')}
          </h1>
          <p className="text-slate-600 text-base max-w-2xl mx-auto">
            {t('contact.sub')}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-8">
          {/* Offices List */}
          <div className="md:col-span-2 space-y-6">
            <h2 className="text-lg font-bold text-navy-900">{t('contact.addresses')}</h2>
            
            {/* Delhi Office */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm hover:scale-[1.01] hover:shadow-md hover:border-saffron-400/80 transition-all duration-300 text-left">
              <span className="text-xs font-bold text-saffron-600 tracking-wider uppercase block mb-3">{t('contact.delhiTitle')}</span>
              <ul className="space-y-3 text-xs text-slate-500">
                <li className="flex items-start">
                  <MapPin className="w-4 h-4 mr-2.5 text-navy-900 shrink-0 mt-0.5" />
                  <span className="whitespace-pre-line text-left block">{tContent(settings.delhiOffice.address)}</span>
                </li>
                {settings.delhiOffice.phone && parsePhoneNumbers(settings.delhiOffice.phone).length > 0 && (
                  <li className="flex items-start">
                    <Phone className="w-4 h-4 mr-2.5 text-navy-900 shrink-0 mt-0.5" />
                    <div className="flex flex-col space-y-0.5">
                      {parsePhoneNumbers(settings.delhiOffice.phone).map((phone, idx) => (
                        <a key={idx} href={phone.href} className="hover:text-saffron-600 transition-colors">
                          {phone.display}
                        </a>
                      ))}
                    </div>
                  </li>
                )}
                <li className="flex items-center">
                  <Mail className="w-4 h-4 mr-2.5 text-navy-900 shrink-0" />
                  <a href={`mailto:${settings.delhiOffice.email}`} className="hover:text-saffron-600 transition-colors">
                    {settings.delhiOffice.email}
                  </a>
                </li>
              </ul>
            </div>

            {/* State Office */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm hover:scale-[1.01] hover:shadow-md hover:border-saffron-400/80 transition-all duration-300 text-left">
              <span className="text-xs font-bold text-saffron-600 tracking-wider uppercase block mb-3">{t('contact.stateTitle')}</span>
              <ul className="space-y-3 text-xs text-slate-500">
                <li className="flex items-start">
                  <MapPin className="w-4 h-4 mr-2.5 text-navy-900 shrink-0 mt-0.5" />
                  <div>
                    <span className="whitespace-pre-line text-left block">{tContent(settings.stateOffice.address)}</span>
                    <a 
                      href="https://maps.app.goo.gl/UGBYRAj8ajomW9738"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[10px] font-bold text-saffron-600 hover:text-saffron-700 mt-1.5 inline-flex items-center space-x-1 transition-colors"
                    >
                      <span>View on Google Maps</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </li>
                <li className="flex items-start">
                  <Phone className="w-4 h-4 mr-2.5 text-navy-900 shrink-0 mt-0.5" />
                  <div className="flex flex-col space-y-0.5">
                    {parsePhoneNumbers(settings.stateOffice.phone).map((phone, idx) => (
                      <a key={idx} href={phone.href} className="hover:text-saffron-600 transition-colors">
                        {phone.display}
                      </a>
                    ))}
                  </div>
                </li>
                <li className="flex items-center">
                  <Mail className="w-4 h-4 mr-2.5 text-navy-900 shrink-0" />
                  <a href={`mailto:${settings.stateOffice.email}`} className="hover:text-saffron-600 transition-colors">
                    {settings.stateOffice.email}
                  </a>
                </li>
              </ul>
            </div>

            {/* Social Media Channels */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm hover:scale-[1.01] hover:shadow-md hover:border-saffron-400/80 transition-all duration-300 text-left">
              <span className="text-xs font-bold text-saffron-600 tracking-wider uppercase block mb-2">Social Connect</span>
              <h3 className="text-sm font-bold text-navy-900 mb-4">Official Channels</h3>
              <div className="flex items-center space-x-3.5">
                <a
                  href="https://www.instagram.com/ramakrishnabhashyam/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-10 h-10 rounded-xl bg-gradient-to-tr from-yellow-500 via-red-500 to-purple-600 text-white flex items-center justify-center hover:scale-105 transition-all shadow-sm cursor-pointer"
                  title="Instagram"
                >
                  <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                    <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.051.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 1 0 0 12.324 6.162 6.162 0 0 0 0-12.324zM12 16a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm6.406-11.845a1.44 1.44 0 1 0 0 2.881 1.44 1.44 0 0 0 0-2.881z" />
                  </svg>
                </a>
                <a
                  href="https://www.youtube.com/@ramakrishnabhashyam"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-10 h-10 rounded-xl bg-red-600 text-white flex items-center justify-center hover:scale-105 transition-all shadow-sm cursor-pointer"
                  title="YouTube"
                >
                  <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                    <path d="M23.498 6.163a3.003 3.003 0 0 0-2.11-2.108C19.53 3.5 12 3.5 12 3.5s-7.53 0-9.388.555A3.003 3.003 0 0 0 .502 6.163C0 8.07 0 12 0 12s0 3.93.502 5.837a3.003 3.003 0 0 0 2.11 2.108C4.47 20.5 12 20.5 12 20.5s7.53 0 9.388-.555a3.003 3.003 0 0 0 2.11-2.108C24 15.93 24 12 24 12s0-3.93-.502-5.837zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
                  </svg>
                </a>
                <a
                  href="https://x.com/bhashyambrk"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-10 h-10 rounded-xl bg-black text-white flex items-center justify-center hover:scale-105 transition-all shadow-sm cursor-pointer"
                  title="Twitter / X"
                >
                  <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                  </svg>
                </a>
              </div>
            </div>
          </div>

          {/* Google Map */}
          <div className="md:col-span-3">
            <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm h-full flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div>
                  <span className="text-xs font-bold text-saffron-600 tracking-wider uppercase block mb-1">Location Map</span>
                  <h2 className="text-lg font-bold text-navy-900">Bhashyam Rama Krishna Party Office</h2>
                </div>
                <a
                  href="https://maps.app.goo.gl/UGBYRAj8ajomW9738"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-saffron-50 hover:bg-saffron-100 text-saffron-800 text-xs font-bold border border-saffron-200 transition-colors"
                >
                  <span>Open in Google Maps</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

              <div className="flex-1 min-h-[380px] sm:min-h-[450px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                <iframe
                  src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3761.9298720132156!2d80.41687474040381!3d16.321155167017736!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3a358bab8c1b11a1%3A0xc4c098fdfed53449!2sBhashyam%20Rama%20Krishna%20Party%20Office!5e0!3m2!1sen!2sin!4v1797430904772!5m2!1sen!2sin"
                  className="w-full h-full min-h-[380px] sm:min-h-[450px] border-0"
                  allowFullScreen
                  loading="lazy"
                  referrerPolicy="strict-origin-when-cross-origin"
                  title="Bhashyam Rama Krishna Party Office Google Map"
                />
              </div>
            </div>
          </div>
        </div>

      </div>
    </div>
  )
}
