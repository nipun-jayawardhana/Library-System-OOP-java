package com.library;

import java.util.List;
import java.util.Scanner;

/**
 * Main application class. Displays a CLI menu and handles user commands.
 */
public class Main {
    private static final Library library = new Library();
    private static final Scanner scanner = new Scanner(System.in);

    public static void main(String[] args) {
        // Pre-seed some default data to make the app ready-to-use
        seedDefaultData();

        boolean running = true;
        while (running) {
            printHeader();
            System.out.println("1. Add a Library Item (Book/Magazine)");
            System.out.println("2. Register a Member (Student/Staff)");
            System.out.println("3. Borrow an Item");
            System.out.println("4. Return an Item");
            System.out.println("5. Search Catalog");
            System.out.println("6. Display All Items");
            System.out.println("7. Display All Members");
            System.out.println("8. Reset/Re-Seed Mock Data");
            System.out.println("9. Exit");
            System.out.print("\nChoose an option (1-9): ");

            String choiceStr = scanner.nextLine().trim();
            System.out.println();

            switch (choiceStr) {
                case "1":
                    addItemMenu();
                    break;
                case "2":
                    registerMemberMenu();
                    break;
                case "3":
                    borrowItemMenu();
                    break;
                case "4":
                    returnItemMenu();
                    break;
                case "5":
                    searchItemMenu();
                    break;
                case "6":
                    displayAllItems();
                    break;
                case "7":
                    displayAllMembers();
                    break;
                case "8":
                    library.clear();
                    seedDefaultData();
                    System.out.println("Database successfully re-seeded with demo data!");
                    break;
                case "9":
                    running = false;
                    System.out.println("Thank you for using the Library Management System!");
                    break;
                default:
                    System.out.println("Invalid choice. Please enter a number between 1 and 9.");
            }
            if (running) {
                System.out.print("\nPress Enter to return to the menu...");
                scanner.nextLine();
            }
        }
        scanner.close();
    }

    private static void printHeader() {
        System.out.println("\n==============================================");
        System.out.println("      LIBRARY MANAGEMENT SYSTEM (OOP)         ");
        System.out.println("==============================================");
    }

    private static void addItemMenu() {
        System.out.println("--- Add a Library Item ---");
        System.out.print("Item Type (1 for Book, 2 for Magazine): ");
        String type = scanner.nextLine().trim();

        if (!type.equals("1") && !type.equals("2")) {
            System.out.println("Invalid item type selection.");
            return;
        }

        System.out.print("Enter Item ID (e.g. B101): ");
        String itemId = scanner.nextLine().trim();
        if (itemId.isEmpty()) {
            System.out.println("Item ID cannot be empty.");
            return;
        }

        System.out.print("Enter Title: ");
        String title = scanner.nextLine().trim();
        if (title.isEmpty()) {
            System.out.println("Title cannot be empty.");
            return;
        }

        System.out.print(type.equals("1") ? "Enter Author: " : "Enter Publisher: ");
        String creator = scanner.nextLine().trim();
        if (creator.isEmpty()) {
            System.out.println("Creator cannot be empty.");
            return;
        }

        if (type.equals("1")) {
            System.out.print("Enter ISBN: ");
            String isbn = scanner.nextLine().trim();

            int pages = 0;
            System.out.print("Enter Page Count: ");
            try {
                pages = Integer.parseInt(scanner.nextLine().trim());
                if (pages <= 0) {
                    System.out.println("Page count must be greater than 0.");
                    return;
                }
            } catch (NumberFormatException e) {
                System.out.println("Invalid page count format.");
                return;
            }

            Book book = new Book(itemId, title, creator, isbn, pages);
            library.addItem(book);
        } else {
            int issueNum = 0;
            System.out.print("Enter Issue Number: ");
            try {
                issueNum = Integer.parseInt(scanner.nextLine().trim());
                if (issueNum <= 0) {
                    System.out.println("Issue number must be greater than 0.");
                    return;
                }
            } catch (NumberFormatException e) {
                System.out.println("Invalid issue number format.");
                return;
            }

            System.out.print("Enter Publication Date (e.g., July 2026): ");
            String pubDate = scanner.nextLine().trim();
            if (pubDate.isEmpty()) {
                System.out.println("Publication date cannot be empty.");
                return;
            }

            Magazine magazine = new Magazine(itemId, title, creator, issueNum, pubDate);
            library.addItem(magazine);
        }
    }

    private static void registerMemberMenu() {
        System.out.println("--- Register a Member ---");
        System.out.print("Member Type (1 for Student, 2 for Staff): ");
        String type = scanner.nextLine().trim();

        if (!type.equals("1") && !type.equals("2")) {
            System.out.println("Invalid member type selection.");
            return;
        }

        System.out.print("Enter Member ID (e.g. M101): ");
        String memberId = scanner.nextLine().trim();
        if (memberId.isEmpty()) {
            System.out.println("Member ID cannot be empty.");
            return;
        }

        System.out.print("Enter Member Name: ");
        String name = scanner.nextLine().trim();
        if (name.isEmpty()) {
            System.out.println("Name cannot be empty.");
            return;
        }

        if (type.equals("1")) {
            StudentMember student = new StudentMember(memberId, name);
            library.registerMember(student);
        } else {
            StaffMember staff = new StaffMember(memberId, name);
            library.registerMember(staff);
        }
    }

    private static void borrowItemMenu() {
        System.out.println("--- Borrow an Item ---");
        System.out.print("Enter Member ID: ");
        String memberId = scanner.nextLine().trim();
        System.out.print("Enter Item ID to borrow: ");
        String itemId = scanner.nextLine().trim();

        library.borrowItem(memberId, itemId);
    }

    private static void returnItemMenu() {
        System.out.println("--- Return an Item ---");
        System.out.print("Enter Member ID: ");
        String memberId = scanner.nextLine().trim();
        System.out.print("Enter Item ID to return: ");
        String itemId = scanner.nextLine().trim();

        library.returnItem(memberId, itemId);
    }

    private static void searchItemMenu() {
        System.out.println("--- Search Catalog ---");
        System.out.print("Enter search keyword (title or author/publisher): ");
        String keyword = scanner.nextLine().trim();

        List<LibraryItem> results = library.searchItem(keyword);
        if (results.isEmpty()) {
            System.out.println("No matching items found for: \"" + keyword + "\"");
        } else {
            System.out.println("\nSearch Results (" + results.size() + " matches):");
            System.out.println("--------------------------------------------------------------------------------");
            for (LibraryItem item : results) {
                System.out.println(item.getDetails());
            }
            System.out.println("--------------------------------------------------------------------------------");
        }
    }

    private static void displayAllItems() {
        System.out.println("--- Catalog Items ---");
        List<LibraryItem> items = library.getAllItems();
        if (items.isEmpty()) {
            System.out.println("The library is currently empty.");
        } else {
            System.out.println("--------------------------------------------------------------------------------");
            for (LibraryItem item : items) {
                System.out.println(item.getDetails());
            }
            System.out.println("--------------------------------------------------------------------------------");
        }
    }

    private static void displayAllMembers() {
        System.out.println("--- Registered Members ---");
        List<Member> members = library.getAllMembers();
        if (members.isEmpty()) {
            System.out.println("No registered members.");
        } else {
            System.out.println("--------------------------------------------------------------------------------");
            for (Member member : members) {
                System.out.println(member);
                List<LibraryItem> borrowed = member.getBorrowedItems();
                if (!borrowed.isEmpty()) {
                    System.out.print("  -> Borrowed: ");
                    for (int i = 0; i < borrowed.size(); i++) {
                        System.out.print(borrowed.get(i).getTitle() + " (ID: " + borrowed.get(i).getItemId() + ")");
                        if (i < borrowed.size() - 1) {
                            System.out.print(", ");
                        }
                    }
                    System.out.println();
                }
            }
            System.out.println("--------------------------------------------------------------------------------");
        }
    }

    private static void seedDefaultData() {
        // Books
        library.addItem(new Book("B01", "Effective Java", "Joshua Bloch", "978-0134685991", 412));
        library.addItem(new Book("B02", "Clean Code", "Robert C. Martin", "978-0132350884", 464));
        library.addItem(new Book("B03", "Design Patterns", "Erich Gamma", "978-0201633610", 395));
        library.addItem(new Book("B04", "Head First Java", "Kathy Sierra", "978-1492037255", 720));

        // Magazines
        library.addItem(new Magazine("M01", "Wired Magazine", "Condé Nast", 342, "June 2026"));
        library.addItem(new Magazine("M02", "National Geographic", "Disney Publishing", 1089, "May 2026"));

        // Members
        library.registerMember(new StudentMember("S01", "Alice Smith"));
        library.registerMember(new StudentMember("S02", "Bob Johnson"));
        library.registerMember(new StaffMember("T01", "Dr. Sarah Conner"));
    }
}
