//import React from "react";
import { BrowserRouter, Routes, Route, Link } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { isStaff } from "./utils/roles";
//import Navigation from "./components/Navigation";
import ProtectedRoute from "./components/ProtectedRoute";
import LoginPage from "./pages/LoginPage";
import WelcomePage from "./pages/WelcomePage";
import ContributionsPage from "./pages/ContributionsPage";
import LoansPage from "./pages/LoansPage";
import MyLoansPage from "./pages/MyLoansPage";
import RegisterPage from "./pages/RegisterPage";
import MemberDetailPage from "./pages/MemberDetailPage";
import MemberBalancesPage from "./pages/MemberBalancesPage";
import MembersPage from "./pages/MemberPage";
import MyProfilePage from "./pages/MyProfilePage";
import DashboardPage from "./pages/DashboardPage";
//import Logo from "./components/ui/Logo";
import LogoWatermark from "./components/ui/LogoWatermark";
import PaymentsLedgerPage from "./pages/PaymentsLedgerPage";
import PaymentDistributionPage from "./pages/PaymentDistributionPage";
import ChangePasswordPage from "./pages/ChangePasswordPage";
import ProductsPage from "./pages/ProductsPage";
import JournalEntryPage from "./pages/JournalEntryPage";
import TrialBalancePage from "./pages/TrialBalancePage";
import IncomeExpenditurePage from "./pages/IncomeExpenditurePage";
import BalanceSheetPage from "./pages/BalanceSheetPage";
import Sidebar from "./components/Sidebar";
import ScrollToTop from "./components/ScrollToTop";
import AccountLedgerPage from "./pages/AccountLedgerPage";
import WithdrawalPage from "./pages/WithdrawalPage";
import ExcelImportPage from "./pages/ExcelImportPage";
import SuperAdminPage from "./pages/SuperAdminPage";
import ChartOfAccountsPage from "./pages/ChartOfAccountsPage";
import LoanPerformancePage from "./pages/LoanPerformancePage";
import MemberLedgerPage from "./pages/MemberLedgerPage";
import MyLedgerPage from "./pages/MyLedgerPage";
import SchedulePage from "./pages/SchedulePage";
import CooperativeSettingsPage from "./pages/CooperativeSettingsPage";
import BankLoanImportPage from "./pages/BankLoanImportPage";
import CarryForwardPage from "./pages/CarryForwardPage";
import UsersPage from "./pages/UsersPage";
import BackupPage from "./pages/BackupPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import ActivatePage from "./pages/ActivatePage";

import MyReceiptsPage from "./pages/MyReceiptsPage";
import NoticesPage from "./pages/NoticesPage";
import MyRequestsPage from "./pages/MyRequestsPage";
import RequestsPage from "./pages/RequestsPage";
import RequestRulesPage from "./pages/RequestRulesPage";
import MemberDuesPage from "./pages/MemberDuesPage";
import ActivityLogPage from "./pages/ActivityLogPage";
import YearEndPage from "./pages/YearEndPage";
import SettingsHubPage from "./pages/SettingsHubPage";
import FineRulesPage from "./pages/FineRulesPage";
import LoanFormFeesPage from "./pages/LoanFormFeesPage";
import MemberDetailsPage from "./pages/MemberDetailsPage";
import MemberDirectoryPage from "./pages/MemberDirectoryPage";
import PassbookPage from "./pages/PassbookPage";
import MemberPaymentPage from "./pages/MemberPaymentPage";
import CompareExcelPage from "./pages/CompareExcelPage";

function AppContent() {
  const { user, logout } = useAuth();

  return (
    <div className="min-h-screen bg-gray-50 relative lg:flex">
      <LogoWatermark />
      {user && (
        <Sidebar
          isAdmin={isStaff(user.role)}
          onLogout={logout}
          userLabel={user.username || user.email}
          user={user}
        />
      )}

      <main className="relative z-10 flex-1 min-w-0 p-4 sm:p-6">
        {" "}
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/"
            element={
              <ProtectedRoute adminOnly>
                <MembersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/contributions"
            element={
              <ProtectedRoute adminOnly>
                <ContributionsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/loans"
            element={
              <ProtectedRoute adminOnly>
                <LoansPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/members/:id"
            element={
              <ProtectedRoute adminOnly>
                <MemberDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/members/:id/details"
            element={
              <ProtectedRoute adminOnly>
                <MemberDetailsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/members/:id/ledger"
            element={
              <ProtectedRoute adminOnly>
                <MemberLedgerPage />
              </ProtectedRoute>
            }
          />
          <Route path="/welcome" element={<WelcomePage />} />
          <Route path="/register" element={<RegisterPage />} />;
          <Route
            path="/my-loans"
            element={
              <ProtectedRoute>
                <MyLoansPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/my-profile"
            element={
              <ProtectedRoute>
                <MyProfilePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/my-profile/ledger"
            element={
              <ProtectedRoute>
                <MyLedgerPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/member-balances"
            element={
              <ProtectedRoute adminOnly>
                <MemberBalancesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute adminOnly>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/payments-ledger"
            element={
              <ProtectedRoute adminOnly>
                <PaymentsLedgerPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/payment-entry"
            element={
              <ProtectedRoute adminOnly>
                <PaymentDistributionPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/change-password"
            element={
              <ProtectedRoute>
                <ChangePasswordPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/products"
            element={
              <ProtectedRoute adminOnly>
                <ProductsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/journal-entry"
            element={
              <ProtectedRoute adminOnly>
                <JournalEntryPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/trial-balance"
            element={
              <ProtectedRoute adminOnly>
                <TrialBalancePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/income-expenditure"
            element={
              <ProtectedRoute adminOnly>
                <IncomeExpenditurePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/balance-sheet"
            element={
              <ProtectedRoute adminOnly>
                <BalanceSheetPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/account-ledger"
            element={
              <ProtectedRoute adminOnly>
                <AccountLedgerPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/withdrawal"
            element={
              <ProtectedRoute adminOnly>
                <WithdrawalPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/excel-import"
            element={
              <ProtectedRoute adminOnly>
                <ExcelImportPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/super-admin"
            element={
              <ProtectedRoute superAdmin>
                <SuperAdminPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/chart-of-accounts"
            element={
              <ProtectedRoute adminOnly>
                <ChartOfAccountsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/loan-performance"
            element={
              <ProtectedRoute adminOnly>
                <LoanPerformancePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/schedule"
            element={
              <ProtectedRoute adminOnly>
                <SchedulePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/settings"
            element={
              <ProtectedRoute adminOnly>
                <CooperativeSettingsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/bank-loan-import"
            element={
              <ProtectedRoute adminOnly>
                <BankLoanImportPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/carry-forward"
            element={
              <ProtectedRoute adminOnly>
                <CarryForwardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/users"
            element={
              <ProtectedRoute adminOnly>
                <UsersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/backup"
            element={
              <ProtectedRoute adminOnly>
                <BackupPage />
              </ProtectedRoute>
            }
          />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/activate/:token" element={<ActivatePage />} />
          <Route
            path="/my-receipts"
            element={
              <ProtectedRoute>
                <MyReceiptsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/notices"
            element={
              <ProtectedRoute adminOnly>
                <NoticesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/settings"
            element={
              <ProtectedRoute adminOnly>
                <CooperativeSettingsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/my-requests"
            element={
              <ProtectedRoute>
                <MyRequestsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/requests"
            element={
              <ProtectedRoute adminOnly>
                <RequestsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/request-rules"
            element={
              <ProtectedRoute adminOnly>
                <RequestRulesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/member-dues"
            element={
              <ProtectedRoute adminOnly>
                <MemberDuesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/activity-log"
            element={
              <ProtectedRoute adminOnly>
                <ActivityLogPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/year-end"
            element={
              <ProtectedRoute adminOnly>
                <YearEndPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/setup"
            element={
              <ProtectedRoute adminOnly>
                <SettingsHubPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/fine-rules"
            element={
              <ProtectedRoute adminOnly>
                <FineRulesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/loan-form-fees"
            element={
              <ProtectedRoute adminOnly>
                <LoanFormFeesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/member-directory"
            element={
              <ProtectedRoute adminOnly>
                <MemberDirectoryPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/passbook"
            element={
              <ProtectedRoute adminOnly>
                <PassbookPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/member-payment"
            element={
              <ProtectedRoute adminOnly>
                <MemberPaymentPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/compare-excel"
            element={
              <ProtectedRoute adminOnly>
                <CompareExcelPage />
              </ProtectedRoute>
            }
          />
        </Routes>
      </main>
    </div>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ScrollToTop />
        <AppContent />
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
