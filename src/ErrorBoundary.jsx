import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('ARMS application error:', error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <main style={{minHeight:'100vh',display:'grid',placeItems:'center',padding:'24px',background:'#f5f7f3',fontFamily:'Arial,sans-serif',color:'#183d2e'}}>
          <section style={{maxWidth:'620px',width:'100%',padding:'28px',background:'#fff',border:'1px solid #e5ebe4',borderRadius:'16px'}}>
            <p style={{fontSize:'12px',letterSpacing:'2px',fontWeight:700,color:'#8a6c3e'}}>ARMS — PLATEFORME ÉLECTORALE</p>
            <h1 style={{fontSize:'26px',margin:'12px 0'}}>L’application a rencontré une erreur</h1>
            <p style={{fontSize:'14px',lineHeight:1.7,color:'#65746a'}}>La page n’a pas pu s’afficher correctement. Rechargez la page. Si le problème persiste, transmettez ce message à l’administrateur.</p>
            <pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',padding:'12px',borderRadius:'8px',background:'#fff4f2',color:'#963f35',fontSize:'12px'}}>{this.state.error?.message || 'Erreur inconnue'}</pre>
            <button onClick={() => window.location.reload()} style={{padding:'12px 18px',border:0,borderRadius:'8px',background:'#1b4935',color:'#fff',fontWeight:700,cursor:'pointer'}}>Recharger la page</button>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}
