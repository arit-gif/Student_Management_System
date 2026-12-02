/*
 * Student Management System (C Implementation)
 * Institution: Budge Budge Institute of Technology (BBIT) - MAKAUT
 * Department: Computer Science & Engineering (2nd Year / Section A, Session 2026-27)
 * Project Guide: Prof. Ashis Pramanick
 * Team Members:
 *   - Arit Chakraborty (27600125040)
 *   - Anurag Shankar Shaw (27600125041)
 *   - Ena Rushan (27600125038)
 *   - Ali Afreen (27600125039)
 */

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>

#define DATA_FILE "students_records.dat"
#define MAX_STR 128

typedef struct {
    char student_id[32];
    char name[MAX_STR];
    char department[64];
    char semester[32];
    char status[24];
    char email[MAX_STR];
    char phone[32];
    char address[256];
} Student;

void trim_newline(char *str) {
    size_t len = strlen(str);
    while (len > 0 && (str[len - 1] == '\n' || str[len - 1] == '\r')) {
        str[--len] = '\0';
    }
}

void read_line(const char *prompt, char *buffer, size_t size) {
    printf("%s", prompt);
    if (fgets(buffer, (int)size, stdin) != NULL) {
        trim_newline(buffer);
    } else {
        buffer[0] = '\0';
    }
}

void to_uppercase(char *str) {
    for (size_t i = 0; str[i]; i++) {
        str[i] = (char)toupper((unsigned char)str[i]);
    }
}

int id_exists(const char *target_id) {
    FILE *fp = fopen(DATA_FILE, "rb");
    if (!fp) return 0;

    Student s;
    char norm_target[32], norm_current[32];
    strncpy(norm_target, target_id, sizeof(norm_target) - 1);
    norm_target[sizeof(norm_target) - 1] = '\0';
    to_uppercase(norm_target);

    while (fread(&s, sizeof(Student), 1, fp) == 1) {
        strncpy(norm_current, s.student_id, sizeof(norm_current) - 1);
        norm_current[sizeof(norm_current) - 1] = '\0';
        to_uppercase(norm_current);
        if (strcmp(norm_target, norm_current) == 0) {
            fclose(fp);
            return 1;
        }
    }
    fclose(fp);
    return 0;
}

void add_student(void) {
    Student s;
    memset(&s, 0, sizeof(Student));

    printf("\n--- Add New Student Record ---\n");
    read_line("Student ID (e.g., STU-1001): ", s.student_id, sizeof(s.student_id));
    if (strlen(s.student_id) == 0) {
        printf("[Error] Student ID cannot be empty.\n");
        return;
    }
    if (id_exists(s.student_id)) {
        printf("[Conflict] Student ID '%s' already exists!\n", s.student_id);
        return;
    }

    read_line("Full Name: ", s.name, sizeof(s.name));
    if (strlen(s.name) == 0) {
        printf("[Error] Student name is required.\n");
        return;
    }

    read_line("Department (e.g., CSE): ", s.department, sizeof(s.department));
    read_line("Semester (e.g., Semester 3): ", s.semester, sizeof(s.semester));
    read_line("Status (Active / On Leave / Graduated / Inactive): ", s.status, sizeof(s.status));
    if (strlen(s.status) == 0) {
        strcpy(s.status, "Active");
    }
    read_line("Email: ", s.email, sizeof(s.email));
    read_line("Phone: ", s.phone, sizeof(s.phone));
    read_line("Address: ", s.address, sizeof(s.address));

    FILE *fp = fopen(DATA_FILE, "ab");
    if (!fp) {
        perror("Failed to open data file");
        return;
    }
    fwrite(&s, sizeof(Student), 1, fp);
    fclose(fp);
    printf("[Success] Student '%s' (%s) saved.\n", s.name, s.student_id);
}

void view_all_students(void) {
    FILE *fp = fopen(DATA_FILE, "rb");
    if (!fp) {
        printf("\nNo student records found yet.\n");
        return;
    }

    Student s;
    int count = 0;
    printf("\n=========================================================================================\n");
    printf("%-12s | %-22s | %-15s | %-12s | %-10s\n", "STUDENT ID", "NAME", "DEPARTMENT", "SEMESTER", "STATUS");
    printf("-----------------------------------------------------------------------------------------\n");

    while (fread(&s, sizeof(Student), 1, fp) == 1) {
        printf("%-12s | %-22s | %-15s | %-12s | %-10s\n",
               s.student_id, s.name, s.department, s.semester, s.status);
        count++;
    }
    printf("=========================================================================================\n");
    printf("Total records: %d\n", count);
    fclose(fp);
}

void search_student(void) {
    char query[MAX_STR];
    read_line("\nEnter Student ID or Name to search: ", query, sizeof(query));
    if (strlen(query) == 0) return;

    FILE *fp = fopen(DATA_FILE, "rb");
    if (!fp) {
        printf("No student records found.\n");
        return;
    }

    char q_upper[MAX_STR];
    strncpy(q_upper, query, sizeof(q_upper) - 1);
    q_upper[sizeof(q_upper) - 1] = '\0';
    to_uppercase(q_upper);

    Student s;
    int found = 0;
    while (fread(&s, sizeof(Student), 1, fp) == 1) {
        char id_up[32], name_up[MAX_STR];
        strncpy(id_up, s.student_id, sizeof(id_up) - 1);
        id_up[sizeof(id_up) - 1] = '\0';
        to_uppercase(id_up);

        strncpy(name_up, s.name, sizeof(name_up) - 1);
        name_up[sizeof(name_up) - 1] = '\0';
        to_uppercase(name_up);

        if (strstr(id_up, q_upper) != NULL || strstr(name_up, q_upper) != NULL) {
            printf("\n--- Matching Student Record ---\n");
            printf("Student ID : %s\n", s.student_id);
            printf("Name       : %s\n", s.name);
            printf("Department : %s\n", s.department);
            printf("Semester   : %s\n", s.semester);
            printf("Status     : %s\n", s.status);
            printf("Email      : %s\n", s.email);
            printf("Phone      : %s\n", s.phone);
            printf("Address    : %s\n", s.address);
            found++;
        }
    }
    if (!found) {
        printf("No matching student found for '%s'.\n", query);
    }
    fclose(fp);
}

void update_student(void) {
    char target_id[32];
    read_line("\nEnter Student ID to update: ", target_id, sizeof(target_id));

    FILE *fp = fopen(DATA_FILE, "r+b");
    if (!fp) {
        printf("No student records found.\n");
        return;
    }

    char norm_target[32];
    strncpy(norm_target, target_id, sizeof(norm_target) - 1);
    norm_target[sizeof(norm_target) - 1] = '\0';
    to_uppercase(norm_target);

    Student s;
    while (fread(&s, sizeof(Student), 1, fp) == 1) {
        char norm_curr[32];
        strncpy(norm_curr, s.student_id, sizeof(norm_curr) - 1);
        norm_curr[sizeof(norm_curr) - 1] = '\0';
        to_uppercase(norm_curr);

        if (strcmp(norm_target, norm_curr) == 0) {
            char buf[256];
            printf("Updating record for %s (%s). Press Enter to keep current value.\n", s.name, s.student_id);

            read_line("New Name: ", buf, sizeof(buf));
            if (strlen(buf) > 0) strncpy(s.name, buf, sizeof(s.name) - 1);

            read_line("New Department: ", buf, sizeof(buf));
            if (strlen(buf) > 0) strncpy(s.department, buf, sizeof(s.department) - 1);

            read_line("New Semester: ", buf, sizeof(buf));
            if (strlen(buf) > 0) strncpy(s.semester, buf, sizeof(s.semester) - 1);

            read_line("New Status: ", buf, sizeof(buf));
            if (strlen(buf) > 0) strncpy(s.status, buf, sizeof(s.status) - 1);

            read_line("New Email: ", buf, sizeof(buf));
            if (strlen(buf) > 0) strncpy(s.email, buf, sizeof(s.email) - 1);

            read_line("New Phone: ", buf, sizeof(buf));
            if (strlen(buf) > 0) strncpy(s.phone, buf, sizeof(s.phone) - 1);

            read_line("New Address: ", buf, sizeof(buf));
            if (strlen(buf) > 0) strncpy(s.address, buf, sizeof(s.address) - 1);

            fseek(fp, -(long)sizeof(Student), SEEK_CUR);
            fwrite(&s, sizeof(Student), 1, fp);
            fclose(fp);
            printf("[Success] Student record updated.\n");
            return;
        }
    }

    printf("Student ID '%s' not found.\n", target_id);
    fclose(fp);
}

void delete_student(void) {
    char target_id[32];
    read_line("\nEnter Student ID to delete: ", target_id, sizeof(target_id));

    FILE *fp = fopen(DATA_FILE, "rb");
    if (!fp) {
        printf("No student records found.\n");
        return;
    }

    FILE *temp = fopen("temp_students.dat", "wb");
    if (!temp) {
        fclose(fp);
        perror("Failed to open temporary file");
        return;
    }

    char norm_target[32];
    strncpy(norm_target, target_id, sizeof(norm_target) - 1);
    norm_target[sizeof(norm_target) - 1] = '\0';
    to_uppercase(norm_target);

    Student s;
    int deleted = 0;
    while (fread(&s, sizeof(Student), 1, fp) == 1) {
        char norm_curr[32];
        strncpy(norm_curr, s.student_id, sizeof(norm_curr) - 1);
        norm_curr[sizeof(norm_curr) - 1] = '\0';
        to_uppercase(norm_curr);

        if (strcmp(norm_target, norm_curr) == 0) {
            deleted = 1;
        } else {
            fwrite(&s, sizeof(Student), 1, temp);
        }
    }

    fclose(fp);
    fclose(temp);

    remove(DATA_FILE);
    rename("temp_students.dat", DATA_FILE);

    if (deleted) {
        printf("[Success] Deleted student record '%s'.\n", target_id);
    } else {
        printf("Student ID '%s' not found.\n", target_id);
    }
}

void export_csv(void) {
    FILE *fp = fopen(DATA_FILE, "rb");
    if (!fp) {
        printf("No student records available to export.\n");
        return;
    }

    FILE *csv = fopen("students_export.csv", "w");
    if (!csv) {
        fclose(fp);
        perror("Failed to create CSV file");
        return;
    }

    fprintf(csv, "Student ID,Name,Department,Semester,Status,Email,Phone,Address\n");
    Student s;
    int count = 0;
    while (fread(&s, sizeof(Student), 1, fp) == 1) {
        fprintf(csv, "\"%s\",\"%s\",\"%s\",\"%s\",\"%s\",\"%s\",\"%s\",\"%s\"\n",
                s.student_id, s.name, s.department, s.semester, s.status, s.email, s.phone, s.address);
        count++;
    }

    fclose(fp);
    fclose(csv);
    printf("[Success] Exported %d student record(s) to students_export.csv\n", count);
}

int main(void) {
    char choice_buf[16];
    int choice = 0;

    printf("=====================================================\n");
    printf("   CampusDesk - Student Management System (C CLI)    \n");
    printf("   Budge Budge Institute of Technology (BBIT)        \n");
    printf("=====================================================\n");

    while (1) {
        printf("\nMenu:\n");
        printf("  1. Add Student Record\n");
        printf("  2. View All Students\n");
        printf("  3. Search Student (by ID or Name)\n");
        printf("  4. Update Student Record\n");
        printf("  5. Delete Student Record\n");
        printf("  6. Export Directory to CSV\n");
        printf("  0. Exit\n");
        read_line("Select an option: ", choice_buf, sizeof(choice_buf));
        choice = atoi(choice_buf);

        switch (choice) {
            case 1: add_student(); break;
            case 2: view_all_students(); break;
            case 3: search_student(); break;
            case 4: update_student(); break;
            case 5: delete_student(); break;
            case 6: export_csv(); break;
            case 0:
                printf("Exiting Student Management System.\n");
                return 0;
            default:
                printf("Invalid option. Please choose 0-6.\n");
        }
    }
}
