'use client';
// One part of a screen that fails to draw (an odd record, say) shows its fallback instead of taking the whole screen down.
import {Component,type ReactNode} from 'react';

export class Safe extends Component<{fallback:ReactNode;children:ReactNode},{failed:boolean}>{
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true};}
 componentDidCatch(error:unknown){console.error('[bear] part of the screen failed',error);}
 render(){return this.state.failed?this.props.fallback:this.props.children;}
}
