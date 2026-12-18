/**
 * Mentor Student Platform
 * Student Mentor Discovery Page
 */

import { useState } from "react";

import {
  ArrowLeft,
  GraduationCap,
  Search,
  ShieldCheck,
  UsersRound,
  CalendarDays,
} from "lucide-react";

import {
  Link,
  Navigate,
} from "react-router-dom";

import MentorSearchBar from "../../components/mentors/MentorSearchBar";
import MentorFilters from "../../components/mentors/MentorFilters";
import MentorGrid from "../../components/mentors/MentorGrid";
import MentorPagination from "../../components/mentors/MentorPagination";
import MentorProfileDetails from "../../components/mentors/MentorProfileDetails";

import SessionBookingDialog from "../../components/booking/SessionBookingDialog";

import {
  MentorDiscoveryGridSkeleton,
} from "../../components/mentors/MentorGrid";

import useMentorDiscovery from "../../hooks/useMentorDiscovery";

import type {
  MentorPublicProfileResponse,
} from "../../types/mentor";

import {
  useAuthStore,
  selectUser,
  selectAuthStatus,
  getAuthGeneration,
  isLogoutInProgress,
} from "../../stores/authStore";

import { APP_ROUTES } from "../../config/navigation";

import { cn } from "../../utils/cn";

// ============================================================
// BOOKING CONTEXT
// ============================================================

interface BookingContext {
  mentor: MentorPublicProfileResponse;
  studentId: string;
  generation: number;
}

// ============================================================
// PAGE SKELETON
// ============================================================

export function MentorDiscoveryPageSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading mentor discovery"
      className="space-y-6"
    >
      <div
        aria-hidden="true"
        className="animate-pulse space-y-5 motion-reduce:animate-none"
      >
        <div className="h-5 w-40 rounded bg-surface-secondary" />

        <div className="h-48 rounded-window bg-surface-secondary" />

        <div className="h-14 rounded-panel bg-surface-secondary" />

        <div className="h-16 rounded-panel bg-surface-secondary" />
      </div>

      <MentorDiscoveryGridSkeleton count={6} />
    </div>
  );
}

// ============================================================
// DISCOVERY PAGE HEADER
// ============================================================

function MentorDiscoveryHeader() {
  return (
    <section
      className={cn(
        "relative overflow-hidden",
        "rounded-window",
        "border border-white/10",
        "bg-linear-to-br",
        "from-blue-600",
        "via-indigo-600",
        "to-violet-700",
        "p-5 text-white",
        "shadow-card",
        "sm:p-8 lg:p-10",
      )}
    >
      {/* Decorative background */}

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute -right-20 -top-32 size-96 rounded-full border border-white/10 bg-white/5" />

        <div className="absolute -bottom-32 right-20 size-80 rounded-full border border-white/10" />

        <div className="absolute right-10 top-10 hidden size-36 items-center justify-center rounded-full border border-white/15 bg-white/5 lg:flex">
          <GraduationCap
            size={76}
            strokeWidth={1.2}
            className="text-white/40"
          />
        </div>
      </div>

      {/* Header content */}

      <div className="relative z-10 max-w-2xl">
        <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium backdrop-blur-sm">
          <UsersRound
            size={15}
            aria-hidden="true"
          />

          Mentor Discovery
        </div>

        <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">
          Find Your Mentor
        </h1>

        <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/80 sm:text-base">
          Discover experienced mentors, explore
          their technical expertise and book
          personalized mentoring sessions for
          your learning journey.
        </p>

        <div className="mt-6 flex flex-wrap gap-2.5">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-2 text-xs font-medium">
            <Search
              size={15}
              aria-hidden="true"
            />

            Explore Expertise
          </span>

          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-2 text-xs font-medium">
            <GraduationCap
              size={15}
              aria-hidden="true"
            />

            Professional Guidance
          </span>

          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-2 text-xs font-medium">
            <CalendarDays
              size={15}
              aria-hidden="true"
            />

            Book Sessions
          </span>
        </div>
      </div>
    </section>
  );
}

// ============================================================
// DISCOVERY PAGE FOOTER
// ============================================================

function MentorDiscoveryFooter() {
  return (
    <footer
      className={cn(
        "flex flex-col gap-2",
        "border-t border-border",
        "pt-5",
        "text-xs text-muted-foreground",
        "sm:flex-row",
        "sm:items-center",
        "sm:justify-between",
      )}
    >
      <div className="flex items-center gap-2">
        <ShieldCheck
          size={16}
          aria-hidden="true"
          className="shrink-0 text-primary"
        />

        <span>
          Mentor Student Platform
        </span>
      </div>

      <p>
        Session bookings are subject to mentor
        availability and approval.
      </p>
    </footer>
  );
}

// ============================================================
// COMPLETE MENTOR DISCOVERY PAGE
// ============================================================

export function MentorDiscoveryPage() {
  // ==========================================================
  // AUTHENTICATION
  // ==========================================================

  const user = useAuthStore(selectUser);

  const authStatus =
    useAuthStore(selectAuthStatus);

  // ==========================================================
  // MENTOR DISCOVERY
  // ==========================================================

  const discovery = useMentorDiscovery();

  // ==========================================================
  // SESSION BOOKING STATE
  // ==========================================================

  const [bookingContext, setBookingContext] =
    useState<BookingContext | null>(null);

  // ==========================================================
  // AUTHENTICATION GUARDS
  // ==========================================================

  if (authStatus === "initializing") {
    return <MentorDiscoveryPageSkeleton />;
  }

  if (
    authStatus !== "authenticated" ||
    !user
  ) {
    return (
      <Navigate
        to={APP_ROUTES.LOGIN}
        replace
      />
    );
  }

  if (
    user.role !== "student" ||
    !user.is_active
  ) {
    return (
      <Navigate
        to={APP_ROUTES.FORBIDDEN}
        replace
      />
    );
  }

  // ==========================================================
  // DERIVED PAGE STATE
  // ==========================================================

  const controlsDisabled =
    !discovery.isEnabled;

  const showPagination =
    discovery.totalMentors !== null &&
    discovery.totalMentors > 0;

  // Validate the booking context against
  // the current authenticated student.

  const activeBookingMentor =
    bookingContext &&
    bookingContext.studentId === user.id &&
    bookingContext.generation ===
      getAuthGeneration() &&
    !isLogoutInProgress()
      ? bookingContext.mentor
      : null;

  const isBookingOpen =
    activeBookingMentor !== null &&
    !discovery.isMentorProfileOpen;

  // ==========================================================
  // PAGE CHANGE HANDLER
  // ==========================================================

  function handlePageChange(
    page: number,
  ): void {
    discovery.setPage(page);

    document
      .getElementById("mentor-discovery-results")
      ?.scrollIntoView({
        behavior: "instant",
        block: "start",
      });
  }

  // ==========================================================
  // PAGE SIZE CHANGE HANDLER
  // ==========================================================

  function handlePageSizeChange(
    pageSize: number,
  ): void {
    discovery.setPageSize(pageSize);

    document
      .getElementById("mentor-discovery-results")
      ?.scrollIntoView({
        behavior: "instant",
        block: "start",
      });
  }

  // ==========================================================
  // OPEN MENTOR PROFILE
  // ==========================================================

  function handleViewProfile(
    mentorId: string,
  ): void {
    if (
      controlsDisabled ||
      isBookingOpen
    ) {
      return;
    }

    discovery.openMentorProfile(
      mentorId,
    );
  }

  // ==========================================================
  // OPEN SESSION BOOKING
  // ==========================================================

  function handleBookSession(
    mentor: MentorPublicProfileResponse,
  ): void {
    const currentState =
      useAuthStore.getState();

    if (
      controlsDisabled ||
      isLogoutInProgress() ||
      currentState.status !==
        "authenticated" ||
      !currentState.user ||
      currentState.user.role !==
        "student" ||
      !currentState.user.is_active ||
      currentState.user.id ===
        mentor.user_id ||
      mentor.is_available !== true
    ) {
      return;
    }

    // Store the complete mentor profile
    // before closing the profile dialog.

    setBookingContext({
      mentor,

      studentId:
        currentState.user.id,

      generation:
        getAuthGeneration(),
    });

    // Avoid overlapping native dialogs
    // and conflicting body scroll locks.

    discovery.closeMentorProfile();
  }

  // ==========================================================
  // CLOSE SESSION BOOKING
  // ==========================================================

  function handleCloseBooking(): void {
    setBookingContext(null);
  }

  // ==========================================================
  // PAGE RENDER
  // ==========================================================

  return (
    <div
      className={cn(
        "mx-auto w-full min-w-0",
        "space-y-5 sm:space-y-6",
        "animate-fade-in",
        "motion-reduce:animate-none",
      )}
    >
      {/* ================================================== */}
      {/* BACK TO DASHBOARD                                  */}
      {/* ================================================== */}

      <div className="flex items-center justify-between">
        <Link
          to={APP_ROUTES.STUDENT.DASHBOARD}
          className={cn(
            "inline-flex items-center gap-2",
            "rounded-control",
            "px-2 py-2",
            "text-sm font-medium",
            "text-muted-foreground",
            "transition-smooth",
            "hover:bg-surface-hover",
            "hover:text-primary",
            "focus-visible:outline-none",
            "focus-visible:ring-2",
            "focus-visible:ring-ring",
          )}
        >
          <ArrowLeft
            size={17}
            strokeWidth={1.8}
            aria-hidden="true"
          />

          Back to Dashboard
        </Link>
      </div>

      {/* ================================================== */}
      {/* PAGE HEADER                                        */}
      {/* ================================================== */}

      <MentorDiscoveryHeader />

      {/* ================================================== */}
      {/* SEARCH AND FILTERS                                 */}
      {/* ================================================== */}

      <section
        aria-label="Search and filter mentors"
        className="min-w-0 space-y-4"
      >
        <MentorSearchBar
          value={discovery.searchInput}
          onChange={discovery.setSearch}
          onSubmit={discovery.submitSearch}
          onClear={discovery.clearSearch}
          isSearching={discovery.isFetching}
          isDebouncing={
            discovery.isSearchDebouncing
          }
          disabled={controlsDisabled}
          placeholder="Search mentors, skills or expertise..."
        />

        <MentorFilters
          filters={discovery.filters}
          activeFilterCount={
            discovery.activeFilterCount
          }
          onChange={discovery.setFilters}
          onClear={discovery.clearFilters}
          disabled={controlsDisabled}
          isFetching={discovery.isFetching}
        />
      </section>

      {/* ================================================== */}
      {/* ACTUAL BACKEND MENTOR RESULTS                       */}
      {/* ================================================== */}

      <div
        id="mentor-discovery-results"
        className="min-w-0 scroll-mt-24"
      >
        <MentorGrid
          mentors={discovery.mentors}
          totalMentors={
            discovery.totalMentors
          }
          page={discovery.currentPage}
          pageSize={discovery.pageSize}
          search={discovery.debouncedSearch}
          hasActiveCriteria={
            discovery.hasActiveCriteria
          }
          isLoading={discovery.isLoading}
          isFetching={discovery.isFetching}
          isDebouncing={
            discovery.isSearchDebouncing
          }
          isError={discovery.isError}
          errorMessage={
            discovery.error?.message
          }
          disabled={controlsDisabled}
          onViewProfile={
            handleViewProfile
          }
          onRetry={
            discovery.refreshMentors
          }
          onReset={
            discovery.resetDiscovery
          }
        />
      </div>

      {/* ================================================== */}
      {/* SERVER-SIDE PAGINATION                             */}
      {/* ================================================== */}

      {showPagination && (
        <MentorPagination
          currentPage={
            discovery.currentPage
          }
          totalPages={
            discovery.totalPages
          }
          totalMentors={
            discovery.totalMentors
          }
          pageSize={discovery.pageSize}
          hasNextPage={
            discovery.hasNextPage
          }
          hasPreviousPage={
            discovery.hasPreviousPage
          }
          onPageChange={handlePageChange}
          onPageSizeChange={
            handlePageSizeChange
          }
          isLoading={discovery.isLoading}
          isFetching={discovery.isFetching}
          disabled={
            controlsDisabled ||
            discovery.isSearchDebouncing ||
            discovery.isError
          }
        />
      )}

      {/* ================================================== */}
      {/* COMPLETE MENTOR PROFILE DIALOG                     */}
      {/* ================================================== */}

      <MentorProfileDetails
        isOpen={
          discovery.isMentorProfileOpen &&
          !isBookingOpen
        }
        mentor={
          discovery.selectedMentor
        }
        isLoading={
          discovery.isMentorDetailLoading
        }
        isFetching={
          discovery.isMentorDetailFetching
        }
        isError={
          discovery.isMentorDetailError
        }
        errorMessage={
          discovery.mentorDetailError?.message
        }
        onClose={
          discovery.closeMentorProfile
        }
        onRetry={
          discovery.refreshMentorProfile
        }
        onBookSession={
          handleBookSession
        }
        bookingEnabled={
          discovery.isEnabled &&
          !discovery.isMentorDetailError &&
          !discovery.isMentorDetailFetching &&
          discovery.selectedMentor
            ?.is_available === true
        }
      />

      {/* ================================================== */}
      {/* ACTUAL STUDENT SESSION BOOKING DIALOG               */}
      {/* ================================================== */}

      <SessionBookingDialog
        isOpen={isBookingOpen}
        mentor={activeBookingMentor}
        onClose={handleCloseBooking}
      />

      {/* ================================================== */}
      {/* PAGE FOOTER                                        */}
      {/* ================================================== */}

      <MentorDiscoveryFooter />
    </div>
  );
}

// ============================================================
// DEFAULT EXPORT
// ============================================================

export default MentorDiscoveryPage;