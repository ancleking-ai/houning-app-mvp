import { useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import BottomNav from "./components/BottomNav";
import ElderHelpDock from "./components/elder/ElderHelpDock";
import AssistantShell from "./components/assistant/AssistantShell";
import { AssistantProvider } from "./context/AssistantContext";
import { NotificationProvider } from "./context/NotificationContext";
import { UserProvider, useUser } from "./context/UserContext";
import { usePageViewTracking } from "./hooks/usePageView";
import { initAnalyticsLifecycle, setAnalyticsUserId } from "./utils/analytics";
import FoodRemindersPage from "./pages/FoodRemindersPage";
import GroupBuyPage from "./pages/GroupBuyPage";
import GroupBuySharePage from "./pages/GroupBuySharePage";
import CartPage from "./pages/CartPage";
import CheckoutPage from "./pages/CheckoutPage";
import ElderOrderSuccessPage from "./pages/elder/ElderOrderSuccessPage";
import CheckInCashPage from "./pages/CheckInCashPage";
import CareJarPage from "./pages/CareJarPage";
import CareJarPickPage from "./pages/CareJarPickPage";
import StorePlanPage from "./pages/StorePlanPage";
import AdminPosDeskPage from "./pages/admin/AdminPosDeskPage";
import CategoriesPage from "./pages/CategoriesPage";
import HomePage from "./pages/HomePage";
import QuickDishesPage from "./pages/QuickDishesPage";
import RecipeBrowsePage from "./pages/RecipeBrowsePage";
import RecipeDetailPage from "./pages/RecipeDetailPage";
import RecipeSuggestionsPage from "./pages/RecipeSuggestionsPage";
import SettingsPage from "./pages/SettingsPage";
import OrdersPage from "./pages/OrdersPage";
import { DeliveryOrderDetailPage, PosOrderDetailPage } from "./pages/OrderDetailPage";
import FamilyMembersPage from "./pages/FamilyMembersPage";
import PlazaPage from "./pages/PlazaPage";
import PlazaPublishPage from "./pages/PlazaPublishPage";
import PlazaPostDetailPage from "./pages/PlazaPostDetailPage";
import ShoppingListPage from "./pages/ShoppingListPage";
import AdminLayout from "./pages/admin/AdminLayout";
import AdminLoginPage from "./pages/admin/AdminLoginPage";
import AdminDashboardPage from "./pages/admin/AdminDashboardPage";
import AdminProductsPage from "./pages/admin/AdminProductsPage";
import AdminRecipesPage from "./pages/admin/AdminRecipesPage";
import AdminImportPage from "./pages/admin/AdminImportPage";
import AdminInsightsPage from "./pages/admin/AdminInsightsPage";
import AdminRecommendDebugPage from "./pages/admin/AdminRecommendDebugPage";
import PlazaFavoritesPage from "./pages/PlazaFavoritesPage";
import PlazaMyPostsPage from "./pages/PlazaMyPostsPage";
import PlazaLeaderboardPage from "./pages/PlazaLeaderboardPage";
import PlazaBadgesPage from "./pages/PlazaBadgesPage";
import PlazaCouponsPage from "./pages/PlazaCouponsPage";
import MealPlanPage from "./pages/MealPlanPage";
import PlazaSharePage from "./pages/PlazaSharePage";
import PlazaFollowRecipePage from "./pages/PlazaFollowRecipePage";
import AdminMembersPage from "./pages/admin/AdminMembersPage";
import AdminMemberDetailPage from "./pages/admin/AdminMemberDetailPage";
import AdminPurchasesPage from "./pages/admin/AdminPurchasesPage";
import AdminCouponsPage from "./pages/admin/AdminCouponsPage";
import AdminCashRewardsPage from "./pages/admin/AdminCashRewardsPage";
import AdminCareSavingsPage from "./pages/admin/AdminCareSavingsPage";
import AdminCareLoopPage from "./pages/admin/AdminCareLoopPage";
import AdminClosingNotePage from "./pages/admin/AdminClosingNotePage";
import AdminElderModePage from "./pages/admin/AdminElderModePage";
import AdminAuditLogPage from "./pages/admin/AdminAuditLogPage";
import AdminRedeemDeskPage from "./pages/admin/AdminRedeemDeskPage";
import AdminPlazaPage from "./pages/admin/AdminPlazaPage";
import AdminComplaintsPage from "./pages/admin/AdminComplaintsPage";
import AdminPriceInsightsPage from "./pages/admin/AdminPriceInsightsPage";
import AdminAssistantSessionPage from "./pages/admin/AdminAssistantSessionPage";
import AdminAssistantInboxPage from "./pages/admin/AdminAssistantInboxPage";
import AdminAgentsPage from "./pages/admin/AdminAgentsPage";

function ConsumerLayout() {
  const { user, layoutPreference, isElderMode } = useUser();
  const location = useLocation();
  const isSharePage =
    location.pathname.startsWith("/share/plaza/") ||
    location.pathname.startsWith("/share/group/");

  usePageViewTracking(layoutPreference);

  useEffect(() => {
    setAnalyticsUserId(user?.user_id ?? null);
  }, [user?.user_id]);

  useEffect(() => initAnalyticsLifecycle(), []);

  const hideNav =
    isSharePage ||
    location.pathname.startsWith("/recipes/") ||
    location.pathname === "/checkout" ||
    location.pathname.startsWith("/elder/order-success") ||
    location.pathname === "/cash-checkin" ||
    location.pathname === "/care-jar" ||
    location.pathname === "/care-jar/pick" ||
    location.pathname.startsWith("/group-buy/") ||
    location.pathname === "/settings/food-reminders" ||
    location.pathname.startsWith("/plaza/publish") ||
    location.pathname.startsWith("/plaza/posts/") ||
    location.pathname.startsWith("/plaza/follow/") ||
    location.pathname === "/plaza/my" ||
    location.pathname === "/plaza/favorites" ||
    location.pathname === "/plaza/leaderboard" ||
    location.pathname === "/plaza/badges" ||
    location.pathname === "/plaza/coupons";

  const hideAssistant = isSharePage;

  return (
    <AssistantProvider tabBarVisible={!hideNav}>
      <div className="mx-auto min-h-screen w-full max-w-lg overflow-x-hidden bg-pdd-bg">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/categories" element={<CategoriesPage />} />
          <Route path="/cart" element={<CartPage />} />
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/elder/order-success/:orderId" element={<ElderOrderSuccessPage />} />
          <Route path="/store-plan" element={<StorePlanPage />} />
          <Route path="/cash-checkin" element={<CheckInCashPage />} />
          <Route path="/care-jar" element={<CareJarPage />} />
          <Route path="/care-jar/pick" element={<CareJarPickPage />} />
          <Route path="/recipes" element={<RecipeBrowsePage />} />
          <Route path="/meal-plan" element={<MealPlanPage />} />
          <Route path="/recommendations" element={<RecipeSuggestionsPage />} />
          <Route path="/recipes/:id" element={<RecipeDetailPage />} />
          <Route path="/plaza" element={<PlazaPage />} />
          <Route path="/plaza/my" element={<PlazaMyPostsPage />} />
          <Route path="/plaza/favorites" element={<PlazaFavoritesPage />} />
          <Route path="/plaza/leaderboard" element={<PlazaLeaderboardPage />} />
          <Route path="/plaza/badges" element={<PlazaBadgesPage />} />
          <Route path="/plaza/coupons" element={<PlazaCouponsPage />} />
          <Route path="/plaza/follow/:recipeId" element={<PlazaFollowRecipePage />} />
          <Route path="/plaza/publish" element={<PlazaPublishPage />} />
          <Route path="/plaza/posts/:postId" element={<PlazaPostDetailPage />} />
          <Route path="/share/plaza/:postId" element={<PlazaSharePage />} />
          <Route path="/share/group/:id" element={<GroupBuySharePage />} />
          <Route path="/group-buy/:id" element={<GroupBuyPage />} />
          <Route path="/shopping-list" element={<ShoppingListPage />} />
          <Route path="/quick-dishes" element={<QuickDishesPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/settings/orders" element={<OrdersPage />} />
          <Route path="/settings/orders/pos/:purchaseId" element={<PosOrderDetailPage />} />
          <Route path="/settings/orders/:orderId" element={<DeliveryOrderDetailPage />} />
          <Route path="/settings/family-members" element={<FamilyMembersPage />} />
          <Route path="/settings/food-reminders" element={<FoodRemindersPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        {!hideNav && <BottomNav />}
        {isElderMode && !hideNav && !hideAssistant && (
          <ElderHelpDock visible />
        )}
        {!hideAssistant && <AssistantShell />}
      </div>
    </AssistantProvider>
  );
}

function AppLayout() {
  return (
    <Routes>
      <Route path="/admin/login" element={<AdminLoginPage />} />
      <Route path="/admin" element={<AdminLayout />}>
        <Route index element={<AdminDashboardPage />} />
        <Route path="agents" element={<AdminAgentsPage />} />
        <Route path="products" element={<AdminProductsPage />} />
        <Route path="recipes" element={<AdminRecipesPage />} />
        <Route path="import" element={<AdminImportPage />} />
        <Route path="insights" element={<AdminInsightsPage />} />
        <Route path="recommend-debug" element={<AdminRecommendDebugPage />} />
        <Route path="members" element={<AdminMembersPage />} />
        <Route path="members/:userId" element={<AdminMemberDetailPage />} />
        <Route path="purchases" element={<AdminPurchasesPage />} />
        <Route path="coupons" element={<AdminCouponsPage />} />
        <Route path="cash-rewards" element={<AdminCashRewardsPage />} />
        <Route path="care-savings" element={<AdminCareSavingsPage />} />
        <Route path="care-loop" element={<AdminCareLoopPage />} />
        <Route path="closing-notes" element={<AdminClosingNotePage />} />
        <Route path="elder-mode" element={<AdminElderModePage />} />
        <Route path="audit" element={<AdminAuditLogPage />} />
        <Route path="redeem" element={<AdminRedeemDeskPage />} />
        <Route path="pos-desk" element={<AdminPosDeskPage />} />
        <Route path="complaints" element={<AdminComplaintsPage />} />
        <Route path="assistant" element={<AdminAssistantInboxPage />} />
        <Route path="assistant/sessions/:sessionId" element={<AdminAssistantSessionPage />} />
        <Route path="price-insights" element={<AdminPriceInsightsPage />} />
        <Route path="plaza" element={<AdminPlazaPage />} />
      </Route>
      <Route path="/*" element={<ConsumerLayout />} />
    </Routes>
  );
}

export default function App() {
  return (
    <UserProvider>
      <NotificationProvider>
        <div className="min-h-screen">
          <AppLayout />
        </div>
      </NotificationProvider>
    </UserProvider>
  );
}
