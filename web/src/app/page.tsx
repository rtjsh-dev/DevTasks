import Link from 'next/link';
import { BackToTop } from '@/components/landing/back-to-top';
import { Features } from '@/components/landing/features';
import { LandingBoard, LandingProvider, LandingStairs, SamplePicker } from '@/components/landing/landing';
import { OwnTaskForm } from '@/components/landing/own-task';
import { Logo } from '@/components/logo';
import { PageContainer } from '@/components/page-container';
import { PublicHeader } from '@/components/public-header';
import { buttonClass } from '@/components/ui';
import { getMe } from '@/lib/session';

export default async function Page() {
  // The start page still works when the API is down.
  const me = await getMe().catch(() => null);
  const home = me && { href: '/board', label: 'Open your board' };
  return (
    <div className="landing">
      <PublicHeader>
        {home ? (
          <Link href={home.href} className={buttonClass({ size: 'sm' })}>
            {home.label}
          </Link>
        ) : (
          <Link href="/login" className={buttonClass({ size: 'sm' })}>
            Log in
          </Link>
        )}
      </PublicHeader>
      <PageContainer as="main">
        <LandingProvider>
          <div className="grid items-center gap-x-8 pb-10 lg:grid-cols-[5fr_7fr]">
            <div className="pt-8 lg:py-8">
              <h1 className="text-[2.5rem] leading-[2.75rem] tracking-[-0.025em] md:text-[3.5rem] md:leading-[3.75rem] xl:text-[4.25rem] xl:leading-[4.5rem]">
                Your day on <span className="accent-text">one board</span>
              </h1>
              <p className="mt-6 max-w-lg text-lg leading-8 text-muted">
                Move each task from To do to Done, get reminded before it is due, and see what you got through.
              </p>
              <div className="mt-8 flex flex-wrap gap-2">
                <Link href={home?.href ?? '/signup'} className={buttonClass({ variant: 'primary' })}>
                  {home?.label ?? 'Create an account'}
                </Link>
                <a href="#try" className={buttonClass()}>
                  Try it with your own task
                </a>
              </div>
            </div>
            <div className="max-lg:mt-8 lg:text-center">
              <SamplePicker className="mx-auto max-w-md" />
              <LandingStairs className="h-80 md:h-[28rem] lg:h-[clamp(20rem,calc(100dvh-22rem),32rem)]" />
            </div>
          </div>
          <section id="try" aria-labelledby="board-title" className="band scroll-mt-6 py-10 md:py-14">
            <h2 id="board-title" className="text-[2rem] leading-10 tracking-[-0.02em]">
              This is your board
            </h2>
            <p className="mt-3 mb-6 max-w-prose text-muted">
              Drag the sample tasks along as you get through them, or add something you need to do. You do not need an account to try.
            </p>
            {/* No reveal here: a moved or faded parent would throw off the card being dragged. */}
            <div className="rounded-panel border bg-ground p-4 shadow-float">
              <LandingBoard />
            </div>
            <div className="mt-6">
              <OwnTaskForm next={me ? 'board' : 'signup'} />
            </div>
          </section>
        </LandingProvider>
      </PageContainer>
      <PageContainer as="section" aria-label="What DevTasks does" className="py-16 md:py-24">
        <Features />
      </PageContainer>
      <section aria-labelledby="plan-title" className="band band-deep py-16 md:py-20">
        <PageContainer className="reveal flex flex-col items-center gap-6 text-center">
          <h2 id="plan-title" className="text-[2rem] leading-10 tracking-[-0.02em]">
            Plan tomorrow in two minutes
          </h2>
          <Link href="/board" className={buttonClass({ variant: 'primary' })}>
            Open your board
          </Link>
        </PageContainer>
      </section>
      <BackToTop />
      <footer className="band band-deepest">
        <PageContainer className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2 py-6">
          <Logo />
          <p>Made by Rajesh</p>
        </PageContainer>
      </footer>
    </div>
  );
}
